import { describe, expect, it } from "vitest";
import { assignMatchesToTables } from "../domain/tournament/tables";
import type { Match, Team, TournamentSettings } from "../types/domain";
import {
  computeGroupStandings,
  generateGroupStageMatches,
  generateGroupStageKnockoutMatches,
  generateKnockoutMatches,
  getDefaultSettings,
  getRequiredShotoutGroups,
  hasCompletedShotoutPhase,
  resetCompetitionMatches,
  synchronizeShotoutMatches
} from "./tournament";

function team(id: string, name: string): Team {
  return {
    id,
    name,
    playerIds: [],
    playerSummaries: [],
    groupId: "Girone A"
  };
}

function settings(): TournamentSettings {
  return {
    ...getDefaultSettings(),
    id: "competition-1",
    competitionStartAt: "2026-07-01T18:00:00.000Z",
    competitionEndAt: "2026-07-02T02:00:00.000Z",
    teamIds: ["a", "b", "c"]
  };
}

function groupMatch(
  id: string,
  home: Team,
  away: Team,
  homeScore: number,
  awayScore: number,
  winnerTeamId: string
): Match {
  return {
    id,
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "Girone A",
    homeTeamId: home.id,
    awayTeamId: away.id,
    homeTeamName: home.name,
    awayTeamName: away.name,
    homeScore,
    awayScore,
    winnerTeamId,
    status: "completed",
    nextMatchId: null,
    nextSlot: null,
    homeSeedLabel: null,
    awaySeedLabel: null,
    tableNumber: null,
    tableOrder: null,
    timerStartedAt: null,
    timerDurationSeconds: null
  };
}

function tiedGroupMatches(teams: Team[]): Match[] {
  return [
    groupMatch("group-1", teams[0], teams[1], 5, 1, teams[0].id),
    groupMatch("group-2", teams[1], teams[2], 5, 1, teams[1].id),
    groupMatch("group-3", teams[2], teams[0], 5, 1, teams[2].id)
  ];
}

describe("shotout tie-break rules", () => {
  it("does not require a shotout when only the teams from 17th to 20th are tied", () => {
    const teams = Array.from({ length: 20 }, (_, index) =>
      team(`t${String(index + 1).padStart(2, "0")}`, `Team ${index + 1}`)
    );
    const matches = Array.from({ length: 10 }, (_, index) =>
      groupMatch(
        `group-${index + 1}`,
        teams[index * 2],
        teams[index * 2 + 1],
        0,
        0,
        ""
      )
    );
    const qualificationScores = Object.fromEntries(
      teams.map((entry, index) => [entry.id, index < 16 ? 20 - index : 0])
    );

    expect(getRequiredShotoutGroups(teams, matches, {
      ...settings(),
      teamIds: teams.map((entry) => entry.id),
      qualificationScores
    })).toEqual([]);
  });

  it("still requires a shotout when a tie crosses the 16th-place qualification boundary", () => {
    const teams = Array.from({ length: 20 }, (_, index) =>
      team(`t${String(index + 1).padStart(2, "0")}`, `Team ${index + 1}`)
    );
    const matches = Array.from({ length: 10 }, (_, index) =>
      groupMatch(
        `group-${index + 1}`,
        teams[index * 2],
        teams[index * 2 + 1],
        0,
        0,
        ""
      )
    );
    const qualificationScores = Object.fromEntries(
      teams.map((entry, index) => [
        entry.id,
        index < 15 ? 20 - index : index < 17 ? 5 : 4 - (index - 17)
      ])
    );

    expect(getRequiredShotoutGroups(teams, matches, {
      ...settings(),
      teamIds: teams.map((entry) => entry.id),
      qualificationScores
    })).toEqual([{
      groupId: "Girone A",
      stageLabel: "Shotout Girone A",
      teamIds: ["t16", "t17"]
    }]);
  });

  it("does not require a shotout when league points match but qualification scores differ", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];
    const configured = {
      ...settings(),
      qualificationScores: { a: 10, b: 5, c: 1 }
    };

    expect(getRequiredShotoutGroups(teams, tiedGroupMatches(teams), configured))
      .toEqual([]);
  });

  it("creates distinct attempts for multiple point-tie groups in the same standings", () => {
    const teams = [
      team("a", "Alpha"),
      team("b", "Beta"),
      team("c", "Gamma"),
      team("d", "Delta")
    ];
    const matches = [
      groupMatch("ab", teams[0], teams[1], 1, 6, "b"),
      groupMatch("ac", teams[0], teams[2], 6, 1, "a"),
      groupMatch("ad", teams[0], teams[3], 6, 1, "a"),
      groupMatch("bc", teams[1], teams[2], 6, 1, "b"),
      groupMatch("bd", teams[1], teams[3], 1, 6, "d"),
      groupMatch("cd", teams[2], teams[3], 6, 1, "c")
    ];

    const shotouts = synchronizeShotoutMatches(matches, teams, settings())
      .filter((match) => match.stage === "shotout");

    expect(new Set(shotouts.map((match) => match.id)).size).toBe(4);
    expect(new Set(shotouts.map((match) => match.homeTeamId))).toEqual(new Set(["a", "b", "c", "d"]));
  });

  it("generates one individual 60-second attempt for each tied team instead of head-to-head matches", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];

    const matches = synchronizeShotoutMatches(tiedGroupMatches(teams), teams, settings()).filter((match) => match.stage === "shotout");

    expect(matches).toHaveLength(3);
    expect(matches.map((match) => match.stageLabel)).toEqual([
      "Shoutout tra Alpha, Beta e Gamma",
      "Shoutout tra Alpha, Beta e Gamma",
      "Shoutout tra Alpha, Beta e Gamma"
    ]);
    expect(matches.map((match) => match.homeTeamName)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(matches.map((match) => match.awayTeamId)).toEqual([null, null, null]);
    expect(matches.map((match) => match.awayTeamName)).toEqual(["", "", ""]);
    expect(matches.every((match) => match.timerDurationSeconds === 60)).toBe(true);
  });

  it("requires every tied team to record an individual shotout score", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];
    const shotouts = synchronizeShotoutMatches(tiedGroupMatches(teams), teams, settings()).filter((match) => match.stage === "shotout");
    const partial = shotouts.map((match, index) => ({
      ...match,
      homeScore: index < 2 ? 5 + index : null,
      winnerTeamId: index < 2 ? match.homeTeamId : null,
      status: index < 2 ? "completed" as const : "scheduled" as const
    }));

    expect(hasCompletedShotoutPhase(teams, [...tiedGroupMatches(teams), ...partial], settings())).toBe(false);
    expect(hasCompletedShotoutPhase(teams, [
      ...tiedGroupMatches(teams),
      ...partial.map((match, index) => index === 2 ? {
        ...match,
        homeScore: 3,
        winnerTeamId: match.homeTeamId,
        status: "completed" as const
      } : match)
    ], settings())).toBe(true);
  });

  it("uses individual shotout scores to keep the best two tied teams in first and second place", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];
    const shotouts = synchronizeShotoutMatches(tiedGroupMatches(teams), teams, settings())
      .filter((match) => match.stage === "shotout")
      .map((match) => ({
        ...match,
        homeScore: match.homeTeamId === "a" ? 7 : match.homeTeamId === "b" ? 4 : 6,
        winnerTeamId: match.homeTeamId,
        status: "completed" as const
      }));

    const standings = computeGroupStandings(teams, [...tiedGroupMatches(teams), ...shotouts]);

    expect(standings.map((row) => row.teamName)).toEqual(["Alpha", "Gamma", "Beta"]);
    expect(standings.map((row) => row.tieBreakLabel)).toEqual(["Shotout", "Shotout", "Shotout"]);
  });
});

describe("fixed group-stage knockout calendar", () => {
  it("uses the provided 32-team eight-group bracket schema", () => {
    const firstLegs = generateGroupStageKnockoutMatches(8, "single")
      .filter((match) => match.roundOrder === 1 && match.leg === 1)
      .sort((left, right) => left.pairOrder - right.pairOrder);

    expect(firstLegs.map((match) => [match.homeSeedLabel, match.awaySeedLabel])).toEqual([
      ["1 posto Girone A", "2 posto Girone B"],
      ["1 posto Girone C", "2 posto Girone D"],
      ["1 posto Girone E", "2 posto Girone F"],
      ["1 posto Girone G", "2 posto Girone H"],
      ["1 posto Girone B", "2 posto Girone A"],
      ["1 posto Girone D", "2 posto Girone C"],
      ["1 posto Girone F", "2 posto Girone E"],
      ["1 posto Girone H", "2 posto Girone G"]
    ]);
    expect(firstLegs.map((match) => match.nextMatchId)).toEqual([
      "ko-2-1-1",
      "ko-2-1-1",
      "ko-2-2-1",
      "ko-2-2-1",
      "ko-2-3-1",
      "ko-2-3-1",
      "ko-2-4-1",
      "ko-2-4-1"
    ]);
  });

  it("uses the same fixed structure reduced to four groups for 16-team schedules", () => {
    const firstLegs = generateGroupStageKnockoutMatches(4, "single")
      .filter((match) => match.roundOrder === 1 && match.leg === 1)
      .sort((left, right) => left.pairOrder - right.pairOrder);

    expect(firstLegs.map((match) => [match.homeSeedLabel, match.awaySeedLabel])).toEqual([
      ["1 posto Girone A", "2 posto Girone B"],
      ["1 posto Girone C", "2 posto Girone D"],
      ["1 posto Girone B", "2 posto Girone A"],
      ["1 posto Girone D", "2 posto Girone C"]
    ]);
    expect(firstLegs.map((match) => match.nextMatchId)).toEqual([
      "ko-2-1-1",
      "ko-2-1-1",
      "ko-2-2-1",
      "ko-2-2-1"
    ]);
  });
});

describe("table metadata lifecycle", () => {
  it("creates every generated match with unassigned table metadata", () => {
    const teams = [
      team("a", "Alpha"),
      team("b", "Beta"),
      team("c", "Gamma"),
      team("d", "Delta")
    ];

    const generated = [
      ...generateGroupStageMatches(teams, 1, "single"),
      ...generateGroupStageKnockoutMatches(4, "single"),
      ...generateKnockoutMatches(teams, "single").matches
    ];

    expect(generated.every((match) => match.tableNumber === null)).toBe(true);
    expect(generated.every((match) => match.tableOrder === null)).toBe(true);
  });

  it("preserves table assignment when existing shotouts are synchronized again", () => {
    const teams = [team("a", "Alpha"), team("b", "Beta"), team("c", "Gamma")];
    const generated = synchronizeShotoutMatches(tiedGroupMatches(teams), teams, settings());
    const assigned = assignMatchesToTables(generated, 2);
    const synchronized = synchronizeShotoutMatches(assigned, teams, settings());
    const previousById = new Map(
      assigned
        .filter((match) => match.stage === "shotout")
        .map((match) => [match.id, [match.tableNumber, match.tableOrder]])
    );

    expect(
      synchronized
        .filter((match) => match.stage === "shotout")
        .map((match) => [match.id, match.tableNumber, match.tableOrder])
    ).toEqual(
      [...previousById].map(([id, metadata]) => [id, ...metadata])
    );
  });

  it("retains valid table metadata while resetting match results", () => {
    const teams = [
      team("a", "Alpha"),
      team("b", "Beta"),
      team("c", "Gamma"),
      team("d", "Delta")
    ];
    const competition = {
      ...settings(),
      format: "groups" as const,
      groupsCount: 1,
      tableCount: 2
    };
    const assigned = assignMatchesToTables([
      ...generateGroupStageMatches(teams, 1, "single"),
      ...generateGroupStageKnockoutMatches(1, "single")
    ], competition.tableCount);
    const completed = assigned.map((match, index) => index === 0 ? {
      ...match,
      homeScore: 5,
      awayScore: 2,
      winnerTeamId: match.homeTeamId,
      status: "completed" as const
    } : match);
    const reset = resetCompetitionMatches(completed, competition);
    const assignedById = new Map(assigned.map((match) => [
      match.id,
      { tableNumber: match.tableNumber, tableOrder: match.tableOrder }
    ]));

    expect(reset.every((match) => match.tableNumber !== null && match.tableOrder !== null)).toBe(true);
    expect(reset.map((match) => ({
      id: match.id,
      tableNumber: match.tableNumber,
      tableOrder: match.tableOrder
    }))).toEqual(reset.map((match) => ({
      id: match.id,
      ...assignedById.get(match.id)
    })));
    expect(reset.every((match) => match.homeScore === null && match.awayScore === null)).toBe(true);
  });

  it("reassigns and compacts missing or invalid table metadata during reset", () => {
    const teams = [
      team("a", "Alpha"),
      team("b", "Beta"),
      team("c", "Gamma"),
      team("d", "Delta")
    ];
    const competition = {
      ...settings(),
      format: "groups" as const,
      groupsCount: 1,
      tableCount: 2
    };
    const assigned = assignMatchesToTables(
      generateGroupStageMatches(teams, 1, "single"),
      competition.tableCount
    ).map((match, index) => index === 0
      ? { ...match, tableNumber: null, tableOrder: null }
      : index === 1
        ? { ...match, tableNumber: 99, tableOrder: -2 }
        : match);

    const reset = resetCompetitionMatches(assigned, competition);

    expect(reset.every((match) => (
      match.tableNumber !== null
      && match.tableNumber >= 1
      && match.tableNumber <= competition.tableCount
      && match.tableOrder !== null
      && match.tableOrder >= 1
    ))).toBe(true);

    for (let table = 1; table <= competition.tableCount; table += 1) {
      expect(
        reset
          .filter((match) => match.tableNumber === table)
          .map((match) => match.tableOrder)
          .sort((left, right) => (left ?? 0) - (right ?? 0))
      ).toEqual(
        Array.from(
          { length: reset.filter((match) => match.tableNumber === table).length },
          (_, index) => index + 1
        )
      );
    }
  });
});
