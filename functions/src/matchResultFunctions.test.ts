import { describe, expect, it } from "vitest";
import {
  buildNotificationId,
  buildProposalId,
  buildMatchResultWriteIntents,
  buildMatchPersistPayload,
  getActorTeamSide,
  getNextProposalAttempt,
  getTeamMemberIds,
  normalizeCompletedAt,
  parseDirectResultRequest,
  parseProposeResultRequest,
  parseResolveResultRequest,
  parseStartTournamentRequest,
  planProposalCreation,
  planProposalResolution,
  proposalMatchesCurrentMatch,
  requireDirectResultRole
} from "./matchResultFunctions.js";

function expectAppCode(
  action: () => unknown,
  appCode: string,
  code = "invalid-argument"
) {
  expect(action).toThrowError(
    expect.objectContaining({
      code,
      details: { appCode }
    })
  );
}

describe("match result request parsers", () => {
  it("parses a tournament start request", () => {
    expect(parseStartTournamentRequest({ competitionId: "competition-1" }))
      .toEqual({ competitionId: "competition-1" });
  });
  it("parses a valid proposal request", () => {
    expect(parseProposeResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 10,
      awayScore: 4,
      winnerTeamId: "home"
    })).toEqual({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 10,
      awayScore: 4,
      winnerTeamId: "home"
    });
  });

  it("rejects missing or blank proposal IDs", () => {
    expectAppCode(() => parseProposeResultRequest({
      competitionId: "competition-1",
      matchId: " ",
      homeScore: 10,
      awayScore: 4,
      winnerTeamId: "home"
    }), "match/invalid-id");
  });

  it("rejects non-integer proposal scores", () => {
    expectAppCode(() => parseProposeResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 10.5,
      awayScore: 4,
      winnerTeamId: "home"
    }), "match/invalid-score");
  });

  it("parses approval and normalized rejection requests", () => {
    expect(parseResolveResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      proposalId: "proposal-1"
    })).toEqual({
      competitionId: "competition-1",
      matchId: "match-1",
      proposalId: "proposal-1",
      rejectionReason: null
    });

    expect(parseResolveResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      proposalId: "proposal-1",
      rejectionReason: "  risultato   errato "
    }, true)).toEqual({
      competitionId: "competition-1",
      matchId: "match-1",
      proposalId: "proposal-1",
      rejectionReason: "risultato errato"
    });
  });

  it("rejects an invalid required rejection reason", () => {
    expectAppCode(() => parseResolveResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      proposalId: "proposal-1",
      rejectionReason: "no"
    }, true), "match/invalid-rejection-reason");
  });

  it("parses direct saves and rejects invalid winner IDs", () => {
    expect(parseDirectResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 7,
      awayScore: 9,
      winnerTeamId: "away",
      correctionReason: "  Referto   corretto "
    })).toEqual({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 7,
      awayScore: 9,
      winnerTeamId: "away",
      correctionReason: "Referto corretto"
    });

    expectAppCode(() => parseDirectResultRequest({
      competitionId: "competition-1",
      matchId: "match-1",
      homeScore: 7,
      awayScore: 9,
      winnerTeamId: ""
    }), "match/invalid-winner");
  });
});

describe("match result transaction helpers", () => {
  it("uses memberIds and falls back to playerIds", () => {
    expect(getTeamMemberIds({ memberIds: ["user-1", "user-2"], playerIds: ["legacy"] }))
      .toEqual(["user-1", "user-2"]);
    expect(getTeamMemberIds({ playerIds: ["legacy-1", "legacy-2"] }))
      .toEqual(["legacy-1", "legacy-2"]);
    expect(getTeamMemberIds({ memberIds: [], playerIds: ["legacy-1"] }))
      .toEqual([]);
  });

  it("resolves current and linked legacy membership without ambiguity", () => {
    expect(getActorTeamSide(
      "user-1",
      "legacy-1",
      ["legacy-1", "legacy-2"],
      ["user-3", "user-4"]
    )).toBe("home");
    expect(getActorTeamSide(
      "user-1",
      null,
      ["user-1"],
      ["user-1"]
    )).toBeNull();
  });

  it("computes the next attempt from valid positive integers only", () => {
    expect(getNextProposalAttempt([
      { attemptNumber: 1 },
      { attemptNumber: 7 },
      { attemptNumber: "9" },
      { attemptNumber: 3.5 },
      {}
    ])).toBe(8);
    expect(getNextProposalAttempt([])).toBe(1);
  });

  it("builds deterministic proposal and notification IDs", () => {
    expect(buildProposalId("match-1", 3)).toBe("match-1_attempt_3");
    expect(buildNotificationId("match-1_attempt_3", "user-2"))
      .toBe("match-1_attempt_3_user-2");
  });

  it("matches proposal identity only when competition, match and teams are exact", () => {
    const current = {
      competitionId: "competition-1",
      matchId: "match-1",
      homeTeamId: "home",
      awayTeamId: "away"
    };
    expect(proposalMatchesCurrentMatch(current, current)).toBe(true);
    expect(proposalMatchesCurrentMatch(
      { ...current, competitionId: "competition-old" },
      current
    )).toBe(false);
    expect(proposalMatchesCurrentMatch(
      { ...current, homeTeamId: "old-home" },
      current
    )).toBe(false);
  });

  it("plans one proposal using all attempts and snapshots notification recipients", () => {
    expect(planProposalCreation({
      competitionId: "competition-1",
      match: {
        id: "match-1",
        stage: "group",
        status: "scheduled",
        winnerTeamId: null,
        homeTeamId: "home",
        awayTeamId: "away"
      },
      userId: "home-user",
      linkedLegacyPlayerId: null,
      homeMemberIds: ["home-user"],
      awayMemberIds: ["away-user-1", "away-user-2"],
      proposals: [
        { attemptNumber: 2, status: "rejected" },
        { attemptNumber: 5, status: "superseded" }
      ]
    })).toEqual({
      attemptNumber: 6,
      proposalId: "match-1_attempt_6",
      proposerTeamId: "home",
      notificationRecipientIds: ["away-user-1", "away-user-2"]
    });

    expectAppCode(() => planProposalCreation({
      competitionId: "competition-1",
      match: {
        id: "match-1",
        stage: "group",
        status: "scheduled",
        winnerTeamId: null,
        homeTeamId: "home",
        awayTeamId: "away"
      },
      userId: "home-user",
      linkedLegacyPlayerId: null,
      homeMemberIds: ["home-user"],
      awayMemberIds: ["away-user"],
      proposals: [{ attemptNumber: 3, status: "pending" }]
    }), "match/proposal-already-pending");
  });

  it("rejects specific non-proposable states and missing membership", () => {
    const base = {
      competitionId: "competition-1",
      userId: "outsider",
      linkedLegacyPlayerId: null,
      homeMemberIds: ["home-user"],
      awayMemberIds: ["away-user"],
      proposals: [] as Array<{ attemptNumber: number; status: string }>
    };
    expectAppCode(() => planProposalCreation({
      ...base,
      match: {
        id: "match-1",
        stage: "group",
        status: "scheduled",
        winnerTeamId: null,
        homeTeamId: null,
        awayTeamId: "away"
      }
    }), "match/unassigned-team");
    expectAppCode(() => planProposalCreation({
      ...base,
      match: {
        id: "match-1",
        stage: "shotout",
        status: "scheduled",
        winnerTeamId: null,
        homeTeamId: "home",
        awayTeamId: "away"
      }
    }), "match/shotout-not-proposable");
    expectAppCode(() => planProposalCreation({
      ...base,
      match: {
        id: "match-1",
        stage: "group",
        status: "completed",
        winnerTeamId: "home",
        homeTeamId: "home",
        awayTeamId: "away"
      }
    }), "match/already-official");
    expectAppCode(() => planProposalCreation({
      ...base,
      match: {
        id: "match-1",
        stage: "group",
        status: "scheduled",
        winnerTeamId: null,
        homeTeamId: "home",
        awayTeamId: "away"
      }
    }), "match/team-membership-required", "permission-denied");
  });

  it("never resolves stale proposals and uses snapshotted recipients", () => {
    const input = {
      competitionId: "competition-1",
      match: {
        id: "match-1",
        status: "scheduled",
        winnerTeamId: null,
        activeResultProposalId: "proposal-1",
        homeTeamId: "home",
        awayTeamId: "away"
      },
      proposal: {
        id: "proposal-1",
        competitionId: "competition-1",
        matchId: "match-1",
        homeTeamId: "home",
        awayTeamId: "away",
        proposerTeamId: "home",
        status: "pending",
        notificationRecipientIds: ["original-away-user"]
      },
      userId: "current-away-user",
      linkedLegacyPlayerId: null,
      homeMemberIds: ["home-user"],
      awayMemberIds: ["current-away-user"]
    };
    expect(planProposalResolution(input)).toEqual({
      resolvingTeamId: "away",
      notificationRecipientIds: ["original-away-user"]
    });
    expectAppCode(() => planProposalResolution({
      ...input,
      proposal: { ...input.proposal, homeTeamId: "old-home" }
    }), "match/stale-proposal", "failed-precondition");
  });

  it("authorizes direct saves from the fresh transaction profile only", () => {
    expect(requireDirectResultRole({ securityRole: "admin" })).toBe("admin");
    expect(requireDirectResultRole({ role: "marker" })).toBe("marker");
    expectAppCode(
      () => requireDirectResultRole({ securityRole: "user", role: "admin" }),
      "match/score-role-required",
      "permission-denied"
    );
  });

  it("builds complete write intents with immutable history creation", () => {
    expect(buildMatchResultWriteIntents({
      competitionId: "competition-1",
      matchId: "match-1",
      matchIds: ["match-1", "match-2"],
      writesCompetition: true,
      proposalId: "proposal-1",
      notificationRecipientIds: ["user-2", "user-3"],
      historyId: "version-2"
    })).toEqual({
      matchPaths: [
        "competitions/competition-1/matches/match-1",
        "competitions/competition-1/matches/match-2"
      ],
      competitionPath: "competitions/competition-1",
      proposalPath: "competitions/competition-1/matches/match-1/resultProposals/proposal-1",
      notificationPaths: [
        "users/user-2/notifications/proposal-1_user-2",
        "users/user-3/notifications/proposal-1_user-3"
      ],
      historyIntent: {
        operation: "create",
        path: "competitions/competition-1/matches/match-1/resultHistory/version-2"
      }
    });
  });

  it("normalizes completedAt values to ISO for engine and history snapshots", () => {
    const iso = "2026-06-19T17:30:00.000Z";
    expect(normalizeCompletedAt(iso)).toBe(iso);
    expect(normalizeCompletedAt(new Date(iso))).toBe(iso);
    expect(normalizeCompletedAt({ toDate: () => new Date(iso) })).toBe(iso);
    expect(normalizeCompletedAt(null)).toBeNull();
  });

  it("preserves resultUpdatedAt ISO and writes separate updatedAt metadata", () => {
    const metadataTimestamp = { kind: "server-timestamp" };
    expect(buildMatchPersistPayload({
      id: "match-1",
      resultUpdatedAt: "2026-06-19T17:30:00.000Z",
      completedAt: "2026-06-19T17:30:00.000Z",
      optionalField: undefined
    }, true, metadataTimestamp)).toEqual({
      id: "match-1",
      resultUpdatedAt: "2026-06-19T17:30:00.000Z",
      completedAt: "2026-06-19T17:30:00.000Z",
      updatedAt: metadataTimestamp
    });
  });
});
