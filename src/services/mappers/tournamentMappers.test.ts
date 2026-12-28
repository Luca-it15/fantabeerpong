import { describe, expect, it } from "vitest";
import {
  normalizeCompetitionData,
  normalizeHallOfFameSnapshot,
  normalizeTeamData
} from "./tournamentMappers";

import { getScheduleSummary } from "../../utils/tournament";

describe("normalizeCompetitionData", () => {
  it("hides inherited formats and requires a valid choice during setup", () => {
    const draft = { format: "groups", competitionStage: "setup" } as const;
    expect(getScheduleSummary(normalizeCompetitionData("12", draft), [])).toBeNull();
    expect(getScheduleSummary(normalizeCompetitionData("12", { formatConfirmed: true }), [])).toBeNull();
    expect(getScheduleSummary(normalizeCompetitionData("12", { ...draft, formatConfirmed: true }), [])).toContain("girone unico");
  });

  it("keeps historical formats unless explicitly hidden", () => {
    const legacy = { format: "knockout", competitionStage: "completed" } as const;
    expect(getScheduleSummary(normalizeCompetitionData("11", legacy), [])).toContain("eliminazione diretta");
    expect(getScheduleSummary(normalizeCompetitionData("11", { ...legacy, formatConfirmed: false }), [])).toBeNull();
  });

  it("preserves uncapped qualification scores and an explicit elimination count", () => {
    const raw = { format: "groups", championsEliminatedTeams: 8, qualificationScores: { a: 42, b: -1, c: 10.5, d: 0 } } as const;
    expect(normalizeCompetitionData("32", raw)).toMatchObject({
      championsEliminatedTeams: 8,
      qualificationScores: { a: 42, d: 0 }
    });
    expect(normalizeCompetitionData("32", { ...raw, championsEliminatedTeams: 0 }).championsEliminatedTeams).toBe(0);
    expect(normalizeCompetitionData("legacy", { format: "groups" }).championsEliminatedTeams).toBeNull();
  });

  it("defaults legacy competitions to the initial table configuration", () => {
    expect(normalizeCompetitionData("competition-1", {})).toMatchObject({
      tableCount: 1,
      tournamentStartedAt: null,
      activeMatchIdsByTable: {}
    });
  });

  it("keeps only positive integer table counts", () => {
    expect(normalizeCompetitionData("competition-1", { tableCount: 4 }).tableCount).toBe(4);
    expect(normalizeCompetitionData("competition-1", { tableCount: 0 }).tableCount).toBe(1);
    expect(normalizeCompetitionData("competition-1", { tableCount: 1.5 }).tableCount).toBe(1);
  });

  it("keeps normalized active match IDs only for canonical table keys in range", () => {
    expect(normalizeCompetitionData("competition-1", {
      tableCount: 3,
      activeMatchIdsByTable: {
        "0": "match-zero",
        "01": "match-leading-zero",
        "1": "  match-1  ",
        "2": "   ",
        "3": "match-3",
        "4": "match-out-of-range",
        "table-2": "match-2",
        "5": 4 as unknown as string
      }
    }).activeMatchIdsByTable).toEqual({
      "1": "match-1",
      "3": "match-3"
    });
  });

  it("normalizes blank tournament start values to null", () => {
    expect(normalizeCompetitionData("competition-1", {
      tournamentStartedAt: "   "
    }).tournamentStartedAt).toBeNull();
  });
});

describe("normalizeTeamData", () => {
  it("normalizes modern member snapshots into the legacy tournament team contract", () => {
    expect(normalizeTeamData("team-1", {
      name: "Purple Cups",
      memberIds: ["u1", "u2"],
      memberSnapshots: [
        { userId: "u1", displayName: "Luca", profileImageUrl: null },
        { userId: "u2", displayName: "Anna", profileImageUrl: "anna.jpg" }
      ],
      status: "complete"
    })).toMatchObject({
      id: "team-1",
      name: "Purple Cups",
      playerIds: ["u1", "u2"],
      playerSummaries: [
        { id: "u1", fullName: "Luca", label: "Luca" },
        { id: "u2", fullName: "Anna", label: "Anna" }
      ],
      status: "complete"
    });
  });

  it("preserves edition ownership and excluded-team audit data", () => {
    expect(normalizeTeamData("team-1", {
      competitionId: "edition-11",
      name: "Purple Cups",
      ownerId: "u1",
      memberIds: [],
      memberSnapshots: [],
      formerMemberIds: ["u1", "u2"],
      formerMemberSnapshots: [
        { userId: "u1", displayName: "Luca", profileImageUrl: null },
        { userId: "u2", displayName: "Anna", profileImageUrl: null }
      ],
      status: "excluded",
      excludedAt: "2026-06-14T18:00:00.000Z",
      excludedBy: "admin-1"
    })).toMatchObject({
      competitionId: "edition-11",
      ownerId: "u1",
      memberIds: [],
      memberSnapshots: [],
      formerMemberIds: ["u1", "u2"],
      status: "excluded",
      excludedAt: "2026-06-14T18:00:00.000Z",
      excludedBy: "admin-1"
    });
  });
});

describe("normalizeHallOfFameSnapshot", () => {
  it("normalizes nested podium snapshots", () => {
    expect(normalizeHallOfFameSnapshot("edition-10", {
      competitionId: "edition-10",
      competitionName: "10ª edizione",
      editionNumber: 10,
      completedAt: "2026-05-02T01:00:00.000Z",
      beerPongPodium: [
        {
          placement: 1,
          team: {
            id: "alpha",
            name: "Alpha",
            imageUrl: null,
            players: [{ id: "p1", displayName: "Mario", profileImageUrl: null }]
          }
        },
        {
          placement: 3,
          team: {
            id: "gamma",
            name: "Gamma",
            imageUrl: null,
            players: []
          }
        }
      ],
      fantasyPodium: [
        {
          placement: 1,
          ownerId: "u1",
          displayName: "Anna",
          points: 210,
          captainTeam: null,
          picks: []
        }
      ]
    })).toMatchObject({
      id: "edition-10",
      editionNumber: 10,
      beerPongPodium: [
        {
          placement: 1,
          team: {
            id: "alpha",
            name: "Alpha",
            players: [{ displayName: "Mario" }]
          }
        },
        {
          placement: 3,
          team: { id: "gamma" }
        }
      ],
      fantasyPodium: [
        {
          placement: 1,
          displayName: "Anna",
          points: 210
        }
      ]
    });
  });
});
