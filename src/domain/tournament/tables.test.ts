import { describe, expect, it } from "vitest";
import type { Match, TournamentSettings } from "../../types/domain";
import {
  assignMatchesToTables,
  getTournamentStartState,
  isMatchInPlayablePhase,
  isMatchLive,
  selectActiveMatchesByTable
} from "./tables";

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "match-1",
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "Girone A",
    homeTeamId: "team-a",
    awayTeamId: "team-b",
    homeTeamName: "Team A",
    awayTeamName: "Team B",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    tableNumber: null,
    tableOrder: null,
    nextMatchId: null,
    nextSlot: null,
    ...overrides
  };
}

function settings(overrides: Partial<TournamentSettings> = {}): TournamentSettings {
  return {
    id: "competition-1",
    name: "Tournament",
    format: "groups",
    matchMode: "single",
    groupsCount: 2,
    groupDrawMode: "automatic",
    groupDrawAssignments: {},
    teamsAdvancing: 2,
    competitionStartAt: null,
    competitionEndAt: null,
    fantasyLockAt: null,
    tableCount: 2,
    tournamentStartedAt: "2026-06-20T10:00:00.000Z",
    activeMatchIdsByTable: {},
    competitionStage: "groups",
    cupsGroups: 6,
    cupsKnockout: 10,
    visibleKnockoutRound: null,
    teamIds: [],
    maxFantasyTeams: 5,
    captainMultiplier: 2,
    winPoints: 10,
    finalStageGenerated: false,
    ...overrides,
    qualificationScores: overrides.qualificationScores ?? {}
  };
}

describe("assignMatchesToTables", () => {
  it("balances five queue-ordered matches over two tables", () => {
    const input = [
      match({ id: "ko", stage: "knockout", roundOrder: 1 }),
      match({ id: "group-2", pairOrder: 2 }),
      match({ id: "shotout", stage: "shotout" }),
      match({ id: "group-1", pairOrder: 1 }),
      match({ id: "group-3", pairOrder: 3 })
    ];

    const result = assignMatchesToTables(input, 2);

    expect(result.map(({ id, tableNumber, tableOrder }) => ({ id, tableNumber, tableOrder }))).toEqual([
      { id: "ko", tableNumber: 1, tableOrder: 3 },
      { id: "group-2", tableNumber: 2, tableOrder: 1 },
      { id: "shotout", tableNumber: 2, tableOrder: 2 },
      { id: "group-1", tableNumber: 1, tableOrder: 1 },
      { id: "group-3", tableNumber: 1, tableOrder: 2 }
    ]);
    expect(input.every((item) => item.tableNumber === null)).toBe(true);
  });

  it("preserves valid tables while assigning invalid and new matches from current loads", () => {
    const input = [
      match({ id: "kept-2", pairOrder: 2, tableNumber: 2, tableOrder: 7 }),
      match({ id: "new", pairOrder: 3 }),
      match({ id: "kept-1", pairOrder: 1, tableNumber: 1, tableOrder: 4 }),
      match({ id: "invalid", pairOrder: 4, tableNumber: 9, tableOrder: 1 })
    ];

    const result = assignMatchesToTables(input, 2, { preserveAssigned: true });

    expect(result.map(({ id, tableNumber, tableOrder }) => ({ id, tableNumber, tableOrder }))).toEqual([
      { id: "kept-2", tableNumber: 2, tableOrder: 1 },
      { id: "new", tableNumber: 1, tableOrder: 2 },
      { id: "kept-1", tableNumber: 1, tableOrder: 1 },
      { id: "invalid", tableNumber: 2, tableOrder: 2 }
    ]);
  });

  it("rejects a non-positive or non-integer table count", () => {
    expect(() => assignMatchesToTables([], 0)).toThrow();
    expect(() => assignMatchesToTables([], 1.5)).toThrow();
  });
});

describe("isMatchInPlayablePhase", () => {
  it("only accepts matches in the active concrete phase", () => {
    const group = match();
    const shotout = match({ id: "s", stage: "shotout", awayTeamId: null });
    const knockout = match({ id: "k", stage: "knockout", roundOrder: 2 });

    expect(isMatchInPlayablePhase(group, settings({ competitionStage: "groups" }))).toBe(true);
    expect(isMatchInPlayablePhase(shotout, settings({ competitionStage: "shotout" }))).toBe(true);
    expect(isMatchInPlayablePhase(knockout, settings({ competitionStage: "knockout", visibleKnockoutRound: 2 }))).toBe(true);
    expect(isMatchInPlayablePhase(group, settings({ competitionStage: "setup" }))).toBe(false);
    expect(isMatchInPlayablePhase(group, settings({ competitionStage: "completed" }))).toBe(false);
    expect(isMatchInPlayablePhase(knockout, settings({ competitionStage: "knockout", visibleKnockoutRound: 3 }))).toBe(false);
  });
});

describe("selectActiveMatchesByTable", () => {
  it("starts the first six matches and reuses each freed table for the next block-ordered match", () => {
    const matches = Array.from({ length: 12 }, (_, index) => match({
      id: `league-${String(index + 1).padStart(2, "0")}`,
      stageLabel: index < 10 ? "Blocco 1" : "Blocco 2",
      roundOrder: index < 10 ? 1 : 2,
      pairOrder: index + 1,
      homeTeamId: `home-${index + 1}`,
      awayTeamId: `away-${index + 1}`,
      tableNumber: null,
      tableOrder: index + 1
    }));
    const sixTableSettings = settings({ tableCount: 6 });

    const initial = selectActiveMatchesByTable(matches, sixTableSettings, {});
    expect(initial).toEqual({
      "1": "league-01",
      "2": "league-02",
      "3": "league-03",
      "4": "league-04",
      "5": "league-05",
      "6": "league-06"
    });

    matches[1].status = "completed";
    const afterFirstResult = selectActiveMatchesByTable(matches, sixTableSettings, {
      "1": "league-01",
      "3": "league-03",
      "4": "league-04",
      "5": "league-05",
      "6": "league-06"
    });
    expect(afterFirstResult["2"]).toBe("league-07");

    matches[2].status = "completed";
    const afterSecondResult = selectActiveMatchesByTable(matches, sixTableSettings, {
      ...afterFirstResult,
      "3": ""
    });
    expect(afterSecondResult["3"]).toBe("league-08");
  });

  it("opens block 2 as soon as all block 1 matches have started", () => {
    const matches = Array.from({ length: 12 }, (_, index) => match({
      id: `league-${String(index + 1).padStart(2, "0")}`,
      stageLabel: index < 10 ? "Blocco 1" : "Blocco 2",
      roundOrder: index < 10 ? 1 : 2,
      pairOrder: index + 1,
      homeTeamId: `home-${index + 1}`,
      awayTeamId: `away-${index + 1}`,
      status: index < 8 ? "completed" : "scheduled",
      tableNumber: null,
      tableOrder: index + 1
    }));

    expect(selectActiveMatchesByTable(
      matches,
      settings({ tableCount: 3 }),
      { "1": "league-09", "2": "league-10" }
    )).toEqual({
      "1": "league-09",
      "2": "league-10",
      "3": "league-11"
    });
  });

  it("excludes completed, bye, placeholder, hidden-phase and incomplete matches", () => {
    const matches = [
      match({ id: "completed", tableNumber: 1, tableOrder: 1, status: "completed" }),
      match({ id: "bye", tableNumber: 1, tableOrder: 2, status: "bye" }),
      match({ id: "placeholder", tableNumber: 1, tableOrder: 3, homeTeamId: null }),
      match({ id: "hidden", stage: "knockout", roundOrder: 2, tableNumber: 1, tableOrder: 4 }),
      match({ id: "valid", tableNumber: 1, tableOrder: 5 })
    ];

    expect(selectActiveMatchesByTable(matches, settings({ tableCount: 1 }), {})).toEqual({ "1": "valid" });
  });

  it("selects at most one match per table and skips team conflicts", () => {
    const matches = [
      match({ id: "t1", tableNumber: 1, tableOrder: 1, homeTeamId: "a", awayTeamId: "b" }),
      match({ id: "t2-conflict", tableNumber: 2, tableOrder: 1, homeTeamId: "b", awayTeamId: "c" }),
      match({ id: "t2-valid", tableNumber: 2, tableOrder: 2, homeTeamId: "d", awayTeamId: "e" })
    ];

    expect(selectActiveMatchesByTable(matches, settings(), {})).toEqual({ "1": "t1", "2": "t2-valid" });
  });

  it("reconsiders every free table when an earlier table has no compatible match", () => {
    const matches = [
      match({ id: "current", tableNumber: 2, tableOrder: 1, homeTeamId: "a", awayTeamId: "b" }),
      match({ id: "blocked-t1", tableNumber: 1, tableOrder: 1, homeTeamId: "a", awayTeamId: "c" }),
      match({ id: "free-t3", tableNumber: 3, tableOrder: 1, homeTeamId: "d", awayTeamId: "e" })
    ];

    expect(selectActiveMatchesByTable(matches, settings({ tableCount: 3 }), { "2": "current" })).toEqual({
      "1": "free-t3",
      "2": "current"
    });
  });

  it("preserves valid current entries by ascending table and rejects later conflicts or duplicates", () => {
    const matches = [
      match({ id: "stable", tableNumber: 1, tableOrder: 2, homeTeamId: "a", awayTeamId: "b" }),
      match({ id: "earlier", tableNumber: 1, tableOrder: 1, homeTeamId: "c", awayTeamId: "d" }),
      match({ id: "conflict", tableNumber: 2, tableOrder: 1, homeTeamId: "b", awayTeamId: "e" }),
      match({ id: "fallback", tableNumber: 2, tableOrder: 2, homeTeamId: "f", awayTeamId: "g" })
    ];

    expect(
      selectActiveMatchesByTable(matches, settings(), {
        "2": "conflict",
        "1": "stable",
        "invalid": "fallback",
        "3": "stable"
      })
    ).toEqual({ "1": "stable", "2": "earlier" });
  });

  it("accepts a shotout with only its home team", () => {
    const shotout = match({
      id: "shotout",
      stage: "shotout",
      tableNumber: 1,
      tableOrder: 1,
      awayTeamId: null
    });

    expect(selectActiveMatchesByTable([shotout], settings({ tableCount: 1, competitionStage: "shotout" }), {})).toEqual({
      "1": "shotout"
    });
  });

  it("returns no Live matches before start or after completion", () => {
    const input = [match({ tableNumber: 1, tableOrder: 1 })];
    expect(selectActiveMatchesByTable(input, settings({ competitionStage: "setup", tournamentStartedAt: null }), {})).toEqual({});
    expect(selectActiveMatchesByTable(input, settings({ competitionStage: "completed" }), { "1": "match-1" })).toEqual({});
  });
});

describe("state helpers", () => {
  it("identifies Live matches", () => {
    expect(isMatchLive("a", { "1": "a" })).toBe(true);
    expect(isMatchLive("b", { "1": "a" })).toBe(false);
  });

  it("reports tournament start state", () => {
    expect(getTournamentStartState({ hasSchedule: false, tournamentStartedAt: null })).toEqual({
      canStart: false,
      label: "Genera prima il calendario"
    });
    expect(getTournamentStartState({ hasSchedule: true, tournamentStartedAt: null })).toEqual({
      canStart: true,
      label: "Avvia torneo"
    });
    expect(getTournamentStartState({ hasSchedule: true, tournamentStartedAt: "2026-06-20" })).toEqual({
      canStart: false,
      label: "Torneo avviato"
    });
  });

});
