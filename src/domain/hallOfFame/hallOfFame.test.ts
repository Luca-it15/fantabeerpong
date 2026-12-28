import { describe, expect, it } from "vitest";
import type { FantasyRankingRow, Match, Team, TournamentSettings } from "../../types/domain";
import {
  buildEditionRolloverCleanup,
  buildHallOfFameSnapshot,
  buildNextEditionDraft,
  getEditionNumbers
} from "./hallOfFame";
import { getDefaultSettings } from "../../utils/tournament";

function team(id: string, name: string): Team {
  return {
    id,
    name,
    playerIds: [`${id}-p1`, `${id}-p2`],
    playerSummaries: [
      { id: `${id}-p1`, fullName: `${name} Uno`, nickname: null, profileImageUrl: null, label: `${name} Uno` },
      { id: `${id}-p2`, fullName: `${name} Due`, nickname: null, profileImageUrl: null, label: `${name} Due` }
    ],
    groupId: null,
    imageUrl: `${id}.jpg`
  };
}

function match(input: Partial<Match> & Pick<Match, "id" | "roundOrder" | "pairOrder" | "leg">): Match {
  return {
    stage: "knockout",
    stageLabel: input.roundOrder === 2 ? "Finale" : "Semifinali",
    groupId: null,
    homeTeamId: null,
    awayTeamId: null,
    homeTeamName: "",
    awayTeamName: "",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    nextMatchId: null,
    nextSlot: null,
    tableNumber: null,
    tableOrder: null,
    ...input
  };
}

const teams = [
  team("alpha", "Alpha"),
  team("beta", "Beta"),
  team("gamma", "Gamma"),
  team("delta", "Delta")
];

const completedMatches: Match[] = [
  match({
    id: "semi-1",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    homeTeamId: "alpha",
    awayTeamId: "gamma",
    homeTeamName: "Alpha",
    awayTeamName: "Gamma",
    homeScore: 10,
    awayScore: 4,
    winnerTeamId: "alpha",
    status: "completed",
    nextMatchId: "final-1",
    nextSlot: "home"
  }),
  match({
    id: "semi-2",
    roundOrder: 1,
    pairOrder: 2,
    leg: 1,
    homeTeamId: "beta",
    awayTeamId: "delta",
    homeTeamName: "Beta",
    awayTeamName: "Delta",
    homeScore: 10,
    awayScore: 8,
    winnerTeamId: "beta",
    status: "completed",
    nextMatchId: "final-1",
    nextSlot: "away"
  }),
  match({
    id: "final-1",
    roundOrder: 2,
    pairOrder: 1,
    leg: 1,
    homeTeamId: "alpha",
    awayTeamId: "beta",
    homeTeamName: "Alpha",
    awayTeamName: "Beta",
    homeScore: 10,
    awayScore: 7,
    winnerTeamId: "alpha",
    status: "completed"
  })
];

const picks = teams.map(team => ({ ...team, fantasyPoints: 0 }));
const fantasyRanking: FantasyRankingRow[] = [
  { ownerId: "u1", displayName: "Mario", points: 210, captainTeamId: "alpha", picks },
  { ownerId: "u2", displayName: "Anna", points: 180, captainTeamId: "beta", picks: picks.slice(0, 3) },
  { ownerId: "u3", displayName: "Luca", points: 160, captainTeamId: "gamma", picks: picks.slice(1) }
];

function completedCompetition(): TournamentSettings {
  return {
    ...getDefaultSettings(),
    id: "edition-10",
    name: "10ª edizione",
    competitionStage: "completed",
    competitionStartAt: "2026-05-01T18:00:00.000Z",
    competitionEndAt: "2026-05-02T01:00:00.000Z",
    fantasyLockAt: "2026-05-01T18:00:00.000Z",
    teamIds: teams.map((item) => item.id),
    finalStageGenerated: true
  };
}

describe("buildHallOfFameSnapshot", () => {
  it("builds a Beer Pong podium with tied semifinal losers in third place", () => {
    const snapshot = buildHallOfFameSnapshot({
      competition: completedCompetition(),
      editionNumber: 10,
      teams,
      matches: completedMatches,
      fantasyRanking
    });

    expect(snapshot.beerPongPodium.map((entry) => [entry.placement, entry.team.id])).toEqual([
      [1, "alpha"],
      [2, "beta"],
      [3, "gamma"],
      [3, "delta"]
    ]);
    expect(snapshot.beerPongPodium[0].team.players).toHaveLength(2);
  });

  it("snapshots the complete fantasy podium and selected teams", () => {
    const snapshot = buildHallOfFameSnapshot({
      competition: completedCompetition(),
      editionNumber: 10,
      teams,
      matches: completedMatches,
      fantasyRanking
    });

    expect(snapshot.fantasyPodium.map((entry) => [entry.placement, entry.displayName, entry.points])).toEqual([
      [1, "Mario", 210],
      [2, "Anna", 180],
      [3, "Luca", 160]
    ]);
    expect(snapshot.fantasyPodium[0].captainTeam?.id).toBe("alpha");
    expect(snapshot.fantasyPodium[0].picks).toHaveLength(4);
  });

  it("rejects a competition without a complete fantasy podium", () => {
    expect(() => buildHallOfFameSnapshot({
      competition: completedCompetition(),
      editionNumber: 10,
      teams,
      matches: completedMatches,
      fantasyRanking: fantasyRanking.slice(0, 2)
    })).toThrow("Servono almeno tre squadre Fanta");
  });

  it("resolves a double-leg final by aggregate score when wins are tied", () => {
    const doubleFinal = [
      ...completedMatches.slice(0, 2),
      match({
        id: "final-1",
        roundOrder: 2,
        pairOrder: 1,
        leg: 1,
        homeTeamId: "alpha",
        awayTeamId: "beta",
        homeTeamName: "Alpha",
        awayTeamName: "Beta",
        homeScore: 10,
        awayScore: 6,
        winnerTeamId: "alpha",
        status: "completed"
      }),
      match({
        id: "final-2",
        roundOrder: 2,
        pairOrder: 1,
        leg: 2,
        homeTeamId: "beta",
        awayTeamId: "alpha",
        homeTeamName: "Beta",
        awayTeamName: "Alpha",
        homeScore: 10,
        awayScore: 8,
        winnerTeamId: "beta",
        status: "completed"
      })
    ];

    const snapshot = buildHallOfFameSnapshot({
      competition: completedCompetition(),
      editionNumber: 10,
      teams,
      matches: doubleFinal,
      fantasyRanking
    });

    expect(snapshot.beerPongPodium[0].team.id).toBe("alpha");
  });
});

describe("getEditionNumbers", () => {
  it("uses the current edition and supports earlier documents without a number", () => {
    expect(getEditionNumbers({ ...completedCompetition(), editionNumber: 12 })).toEqual({ current: 12, next: 13 });
    expect(getEditionNumbers(completedCompetition())).toEqual({ current: 10, next: 11 });
    expect(getEditionNumbers({ ...completedCompetition(), id: "legacy" })).toEqual({ current: 10, next: 11 });
    expect(getEditionNumbers(getDefaultSettings())).toBeNull();
  });
});

describe("buildNextEditionDraft", () => {
  it("copies rules while clearing edition-specific data", () => {
    const source = {
      ...completedCompetition(),
      formatConfirmed: true,
      qualificationScores: { alpha: 9 },
      fantasyLockAtTimestamp: { seconds: 123 }
    };
    const draft = buildNextEditionDraft(source, 11);

    expect(draft).toMatchObject({
      id: "",
      name: "11ª edizione",
      format: source.format,
      formatConfirmed: false,
      matchMode: source.matchMode,
      groupsCount: source.groupsCount,
      cupsGroups: source.cupsGroups,
      cupsKnockout: source.cupsKnockout,
      maxFantasyTeams: source.maxFantasyTeams,
      captainMultiplier: source.captainMultiplier,
      winPoints: source.winPoints,
      competitionStage: "setup",
      competitionStartAt: null,
      competitionEndAt: null,
      fantasyLockAt: null,
      fantasyLockAtTimestamp: null,
      qualificationScores: {},
      teamIds: [],
      groupDrawAssignments: {},
      finalStageGenerated: false,
      visibleKnockoutRound: null
    });
  });
});

describe("buildEditionRolloverCleanup", () => {
  it("selects active teams, affected users and pending requests from the completed edition", () => {
    expect(buildEditionRolloverCleanup({
      competitionId: "edition-10",
      teams: [
        { ...team("alpha", "Alpha"), competitionId: "edition-10", status: "complete", memberIds: ["u1", "u2"] },
        { ...team("beta", "Beta"), competitionId: "edition-11", status: "recruiting", memberIds: ["u3"] }
      ],
      users: [
        { uid: "u1", activeTeamId: "alpha" },
        { uid: "u2", activeTeamId: "alpha" },
        { uid: "u3", activeTeamId: "beta" }
      ],
      requests: [
        { id: "r1", competitionId: "edition-10", status: "pending" },
        { id: "r2", competitionId: "edition-10", status: "cancelled" },
        { id: "r3", competitionId: "edition-11", status: "pending" }
      ]
    })).toEqual({
      teamIds: ["alpha"],
      userIds: ["u1", "u2"],
      requestIds: ["r1"]
    });
  });
});
