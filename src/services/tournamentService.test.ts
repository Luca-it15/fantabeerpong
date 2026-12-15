import { describe, expect, it } from "vitest";
import type { Match, Team, TournamentSettings } from "../types/domain";
import {
  buildTournamentStoppedPatch,
  normalizeSubscribedMatch,
  prepareFinalStageMatches,
  prepareMatchesAfterTournamentStart,
  toFirestoreMatchPayload
} from "./tournamentService";
import {
  generateGroupStageKnockoutMatches,
  getDefaultSettings,
  synchronizeShotoutMatches
} from "../utils/tournament";

function settings(overrides: Partial<TournamentSettings> = {}): TournamentSettings {
  return {
    ...getDefaultSettings(),
    id: "competition-1",
    format: "groups",
    groupsCount: 1,
    tableCount: 2,
    tournamentStartedAt: "2026-06-20T10:00:00.000Z",
    ...overrides
  };
}

function team(id: string, name: string): Team {
  return {
    id,
    name,
    playerIds: [],
    playerSummaries: [],
    groupId: "Girone A"
  };
}

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "match-1",
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "Girone A",
    homeTeamId: "a",
    awayTeamId: "b",
    homeTeamName: "Alpha",
    awayTeamName: "Beta",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    status: "scheduled",
    nextMatchId: null,
    nextSlot: null,
    homeSeedLabel: null,
    awaySeedLabel: null,
    tableNumber: null,
    tableOrder: null,
    timerStartedAt: null,
    timerDurationSeconds: null,
    ...overrides
  };
}

describe("tournament service pure preparation helpers", () => {
  it("builds the exact stopped-tournament patch used by generation and reset", () => {
    expect(buildTournamentStoppedPatch()).toEqual({
      tournamentStartedAt: null,
      activeMatchIdsByTable: {}
    });
  });

  it("persists table metadata in the Firestore match payload", () => {
    expect(toFirestoreMatchPayload(match({
      tableNumber: 2,
      tableOrder: 4
    }))).toMatchObject({
      tableNumber: 2,
      tableOrder: 4
    });
  });

  it.each([
    ["missing values", undefined, undefined],
    ["zero values", 0, 0],
    ["negative values", -1, -2],
    ["fractional values", 1.5, 2.5],
    ["string values", "1", "2"]
  ])("normalizes legacy %s to null table metadata", (_label, tableNumber, tableOrder) => {
    const raw: Record<string, unknown> = { ...match() };
    raw.tableNumber = tableNumber;
    raw.tableOrder = tableOrder;
    const normalized = normalizeSubscribedMatch("legacy", raw);

    expect(normalized.tableNumber).toBeNull();
    expect(normalized.tableOrder).toBeNull();
  });

  it("assigns newly generated shotouts while preserving existing assignments after start", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];
    const completedGroups = [
      match({
        id: "group-1",
        homeTeamId: "a",
        awayTeamId: "b",
        homeScore: 5,
        awayScore: 1,
        winnerTeamId: "a",
        status: "completed",
        tableNumber: 2,
        tableOrder: 1
      }),
      match({
        id: "group-2",
        homeTeamId: "b",
        awayTeamId: "c",
        homeScore: 5,
        awayScore: 1,
        winnerTeamId: "b",
        status: "completed",
        tableNumber: 2,
        tableOrder: 2
      }),
      match({
        id: "group-3",
        homeTeamId: "c",
        awayTeamId: "a",
        homeScore: 5,
        awayScore: 1,
        winnerTeamId: "c",
        status: "completed",
        tableNumber: 2,
        tableOrder: 3
      })
    ];
    const synchronized = synchronizeShotoutMatches(
      completedGroups,
      teams,
      settings()
    );
    const prepared = prepareMatchesAfterTournamentStart(synchronized, settings());

    expect(
      prepared
        .filter((item) => item.stage === "group")
        .map((item) => [item.id, item.tableNumber, item.tableOrder])
    ).toEqual([
      ["group-1", 2, 1],
      ["group-2", 2, 2],
      ["group-3", 2, 3]
    ]);
    expect(
      prepared
        .filter((item) => item.stage === "shotout")
        .every((item) => item.tableNumber !== null && item.tableOrder !== null)
    ).toBe(true);
  });

  it("prepares final-stage matches by preserving valid assignments and assigning missing matches", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta")];
    const group = match({
      id: "group",
      homeScore: 5,
      awayScore: 2,
      winnerTeamId: "a",
      status: "completed",
      tableNumber: 2,
      tableOrder: 1
    });
    const knockout = generateGroupStageKnockoutMatches(1, "single");

    const prepared = prepareFinalStageMatches(
      [group, ...knockout],
      teams,
      settings()
    );

    expect(prepared.find((item) => item.id === "group")).toMatchObject({
      tableNumber: 2,
      tableOrder: 1
    });
    expect(
      prepared
        .filter((item) => item.stage === "knockout")
        .every((item) => item.tableNumber !== null && item.tableOrder !== null)
    ).toBe(true);
  });
});
