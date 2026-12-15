import { describe, expect, it } from "vitest";
import type { AppUser, Match, Team } from "../../types/domain";
import type {
  MatchNotification,
  MatchResultHistory,
  MatchResultProposal
} from "../../types/matchResults";
import {
  buildMyMatchRows,
  canShowMyMatchesTab,
  countPendingApprovals
} from "./myMatches";

const user: AppUser = {
  uid: "user-home",
  email: "home@example.com",
  displayName: "Home player",
  role: "player",
  participationType: "player",
  linkedLegacyPlayerId: "legacy-home"
};

const team: Team = {
  id: "home",
  name: "Home",
  playerIds: ["legacy-home", "legacy-mate"],
  playerSummaries: [],
  groupId: "group-a",
  memberIds: [],
  memberSnapshots: [],
  status: "complete",
  usedInCompetition: true
};

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "match-1",
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "group-a",
    homeTeamId: "home",
    awayTeamId: "away",
    homeTeamName: "Home",
    awayTeamName: "Away",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    nextMatchId: null,
    nextSlot: null,
    tableNumber: null,
    tableOrder: null,
    ...overrides
  };
}

function proposal(overrides: Partial<MatchResultProposal> = {}): MatchResultProposal {
  return {
    id: "proposal-1",
    competitionId: "competition-1",
    matchId: "match-1",
    attemptNumber: 1,
    status: "pending",
    homeTeamId: "home",
    awayTeamId: "away",
    homeScore: 6,
    awayScore: 3,
    winnerTeamId: "home",
    proposerUserId: "user-home",
    proposerTeamId: "home",
    proposerDisplayName: "Home player",
    createdAt: "2026-06-19T10:00:00.000Z",
    resolvedAt: null,
    resolvedByUserId: null,
    resolvedByTeamId: null,
    resolvedByDisplayName: null,
    rejectionReason: null,
    officialResultVersion: null,
    ...overrides
  };
}

function history(overrides: Partial<MatchResultHistory> = {}): MatchResultHistory {
  return {
    id: "version-2",
    matchId: "match-1",
    resultVersion: 2,
    previousResult: {
      homeScore: 6,
      awayScore: 2,
      winnerTeamId: "home",
      completedAt: "2026-06-19T09:00:00.000Z"
    },
    nextResult: {
      homeScore: 3,
      awayScore: 6,
      winnerTeamId: "away",
      completedAt: "2026-06-19T10:00:00.000Z"
    },
    changedByUserId: "admin-1",
    source: "admin",
    reason: "Referto corretto",
    changedAt: "2026-06-19T10:00:00.000Z",
    ...overrides
  };
}

function notification(overrides: Partial<MatchNotification> = {}): MatchNotification {
  return {
    id: "notification-1",
    type: "match-result-proposal",
    competitionId: "competition-1",
    matchId: "match-1",
    proposalId: "proposal-1",
    title: "Nuovo risultato",
    message: "Risultato da approvare",
    read: false,
    createdAt: "2026-06-19T10:00:00.000Z",
    resolvedAt: null,
    ...overrides
  };
}

describe("canShowMyMatchesTab", () => {
  it("shows the tab to a player in a complete legacy-linked team once a match is assigned", () => {
    expect(canShowMyMatchesTab(user, user, team, [match()])).toBe(true);
  });

  it("hides the tab from viewers, incomplete teams, and calendars without assigned team matches", () => {
    expect(canShowMyMatchesTab({ uid: user.uid }, { ...user, participationType: "viewer" }, team, [match()])).toBe(false);
    expect(canShowMyMatchesTab(user, user, { ...team, status: "recruiting" }, [match()])).toBe(false);
    expect(canShowMyMatchesTab(user, user, team, [match({ homeTeamId: "other" })])).toBe(false);
  });
});

describe("buildMyMatchRows", () => {
  it("allows proposing only while the match is live", () => {
    const base = {
      matches: [match()],
      proposals: [],
      history: [],
      notifications: [],
      teamId: "home",
      currentUserId: user.uid
    };
    expect(buildMyMatchRows({ ...base, liveMatchIds: new Set(["match-1"]) })[0].canPropose).toBe(true);
    expect(buildMyMatchRows({ ...base, liveMatchIds: new Set() })[0].canPropose).toBe(false);
  });
  it("returns only matches assigned to both teams and involving the selected team", () => {
    const rows = buildMyMatchRows({
      matches: [
        match(),
        match({ id: "unknown-ko", stage: "knockout", awayTeamId: null }),
        match({ id: "unrelated", homeTeamId: "third", awayTeamId: "fourth" })
      ],
      proposals: [],
      history: [],
      notifications: [],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows.map((row) => row.match.id)).toEqual(["match-1"]);
    expect(rows[0]).toMatchObject({
      filter: "play",
      state: "proposable",
      opponentTeamId: "away",
      canPropose: true
    });
  });

  it("keeps an own-team pending proposal in play as waiting", () => {
    const rows = buildMyMatchRows({
      matches: [match({ activeResultProposalId: "proposal-1", resultProposalStatus: "pending" } as Partial<Match>)],
      proposals: [proposal()],
      history: [],
      notifications: [],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows[0]).toMatchObject({
      filter: "play",
      state: "waiting-opponent",
      canPropose: false,
      canApprove: false
    });
  });

  it("places a pending opponent proposal in approve and counts it in the badge", () => {
    const rows = buildMyMatchRows({
      matches: [match({ activeResultProposalId: "proposal-1", resultProposalStatus: "pending" } as Partial<Match>)],
      proposals: [proposal({
        proposerUserId: "user-away",
        proposerTeamId: "away",
        winnerTeamId: "away"
      })],
      history: [],
      notifications: [notification()],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows[0]).toMatchObject({
      filter: "approve",
      state: "approval-required",
      canApprove: true,
      canReject: true
    });
    expect(rows[0].notifications).toHaveLength(1);
    expect(countPendingApprovals(rows)).toBe(1);
  });

  it("keeps rejected attempts visible in explicit history while the match remains playable", () => {
    const rejected = proposal({
      status: "rejected",
      resolvedAt: "2026-06-19T11:00:00.000Z",
      rejectionReason: "Punteggio invertito"
    });
    const rows = buildMyMatchRows({
      matches: [match({ resultProposalStatus: "rejected" } as Partial<Match>)],
      proposals: [rejected],
      history: [],
      notifications: [],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows[0]).toMatchObject({
      filter: "play",
      state: "proposable",
      canPropose: true
    });
    expect(rows[0].rejectedHistory).toEqual([rejected]);
    expect(rows[0].proposalHistory).toEqual([rejected]);
  });

  it("places official results in completed with correction history", () => {
    const resultHistory = history();
    const rows = buildMyMatchRows({
      matches: [match({
        status: "completed",
        homeScore: 3,
        awayScore: 6,
        winnerTeamId: "away"
      })],
      proposals: [proposal({ status: "approved", officialResultVersion: 1 })],
      history: [resultHistory],
      notifications: [notification({ read: true, resolvedAt: "2026-06-19T10:01:00.000Z" })],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows[0]).toMatchObject({
      filter: "completed",
      state: "completed",
      canPropose: false,
      canApprove: false,
      canReject: false
    });
    expect(rows[0].resultHistory).toEqual([resultHistory]);
    expect(countPendingApprovals(rows)).toBe(0);
  });

  it("does not count stale or non-resolvable pending proposals", () => {
    const rows = buildMyMatchRows({
      matches: [match({ activeResultProposalId: "proposal-2", resultProposalStatus: "pending" } as Partial<Match>)],
      proposals: [proposal()],
      history: [],
      notifications: [],
      teamId: "home",
      currentUserId: user.uid
    });

    expect(rows[0].filter).toBe("play");
    expect(countPendingApprovals(rows)).toBe(0);
  });
});
