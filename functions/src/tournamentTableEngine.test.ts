import { describe, expect, it } from "vitest";
import {
  assignServerMatchesToTables,
  selectServerActiveMatchesByTable
} from "./tournamentTableEngine.js";
import type { ServerMatch, ServerTournamentSettings } from "./matchResultEngine.js";

function match(id: string, tableNumber: number | null, tableOrder: number | null, home: string, away: string): ServerMatch {
  return {
    id,
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: tableOrder ?? 1,
    leg: 1,
    groupId: "Girone A",
    homeTeamId: home,
    awayTeamId: away,
    homeTeamName: home,
    awayTeamName: away,
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    nextMatchId: null,
    nextSlot: null,
    tableNumber,
    tableOrder
  };
}

function settings(overrides: Partial<ServerTournamentSettings> = {}): ServerTournamentSettings {
  return {
    format: "groups",
    matchMode: "single",
    groupsCount: 2,
    teamsAdvancing: 2,
    competitionStage: "groups",
    finalStageGenerated: false,
    visibleKnockoutRound: null,
    tableCount: 2,
    tournamentStartedAt: "2026-06-20T10:00:00.000Z",
    activeMatchIdsByTable: {},
    ...overrides,
    qualificationScores: overrides.qualificationScores ?? {}
  };
}

describe("server tournament tables", () => {
  it("uses the next block-ordered match on the table that becomes free", () => {
    const matches = Array.from({ length: 12 }, (_, index) => ({
      ...match(
        `league-${String(index + 1).padStart(2, "0")}`,
        null,
        index + 1,
        `home-${index + 1}`,
        `away-${index + 1}`
      ),
      stageLabel: index < 10 ? "Blocco 1" : "Blocco 2",
      roundOrder: index < 10 ? 1 : 2,
      pairOrder: index + 1
    }));
    const sixTableSettings = settings({ tableCount: 6 });
    const initial = selectServerActiveMatchesByTable(matches, sixTableSettings, {});

    expect(initial).toEqual({
      "1": "league-01",
      "2": "league-02",
      "3": "league-03",
      "4": "league-04",
      "5": "league-05",
      "6": "league-06"
    });

    matches[3].status = "completed";
    expect(selectServerActiveMatchesByTable(matches, sixTableSettings, {
      "1": "league-01",
      "2": "league-02",
      "3": "league-03",
      "5": "league-05",
      "6": "league-06"
    })).toEqual({
      "1": "league-01",
      "2": "league-02",
      "3": "league-03",
      "4": "league-07",
      "5": "league-05",
      "6": "league-06"
    });
  });

  it("assigns missing matches while preserving existing queues", () => {
    const result = assignServerMatchesToTables([
      match("m1", 1, 1, "a", "b"),
      match("m2", 2, 1, "c", "d"),
      match("m3", null, null, "e", "f")
    ], 2, { preserveAssigned: true });

    expect(result.map((item) => [item.id, item.tableNumber, item.tableOrder])).toEqual([
      ["m1", 1, 1],
      ["m2", 2, 1],
      ["m3", 1, 2]
    ]);
  });

  it("keeps current live matches and skips conflicting queued teams", () => {
    const matches = [
      { ...match("m1", 1, 1, "a", "b"), status: "completed" as const },
      match("m2", 2, 1, "c", "d"),
      match("m3", 1, 2, "c", "e"),
      match("m4", 1, 3, "f", "g")
    ];

    expect(selectServerActiveMatchesByTable(
      matches,
      settings(),
      { "2": "m2" }
    )).toEqual({ "1": "m4", "2": "m2" });
  });
});
