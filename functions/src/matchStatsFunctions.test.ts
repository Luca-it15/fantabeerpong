import { describe, expect, it } from "vitest";
import {
  buildMatchStatsTransactionPayload,
  isOfficialMatchForStats
} from "./matchStatsFunctions.js";

const officialMatch = {
  status: "completed",
  winnerTeamId: "home-team",
  homeScore: 10,
  awayScore: 4
};

describe("isOfficialMatchForStats", () => {
  it("accepts completed matches with a winner and finite scores", () => {
    expect(isOfficialMatchForStats(officialMatch)).toBe(true);
  });

  it("rejects matches that are not completed or have no winner", () => {
    expect(isOfficialMatchForStats({
      ...officialMatch,
      status: "scheduled"
    })).toBe(false);
    expect(isOfficialMatchForStats({
      ...officialMatch,
      winnerTeamId: null
    })).toBe(false);
    expect(isOfficialMatchForStats({
      ...officialMatch,
      winnerTeamId: " "
    })).toBe(false);
  });

  it("rejects missing, non-number and non-finite scores", () => {
    for (const homeScore of [null, "10", Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(isOfficialMatchForStats({
        ...officialMatch,
        homeScore
      })).toBe(false);
    }

    expect(isOfficialMatchForStats({
      ...officialMatch,
      awayScore: Number.NEGATIVE_INFINITY
    })).toBe(false);
  });
});

describe("buildMatchStatsTransactionPayload", () => {
  const homePlayers = [
    { participantId: "home-1", cupsHit: 2, cupsDefended: 1 },
    { participantId: "home-2", cupsHit: 3, cupsDefended: 2 }
  ];
  const awayPlayers = [
    { participantId: "away-1", cupsHit: 2, cupsDefended: 0 },
    { participantId: "away-2", cupsHit: 2, cupsDefended: 2 }
  ];

  it("ignores a mismatched client winner and uses the official match winner", () => {
    const requestWithWrongWinner = {
      clientWinnerTeamId: "away-team",
      competitionId: "competition-1",
      matchId: "match-1",
      homePlayers,
      awayPlayers,
      officialMatch: {
        homeTeamId: "home-team",
        awayTeamId: "away-team",
        winnerTeamId: "home-team",
        resultVersion: 7,
        statsVersion: 2
      },
      userIdByParticipant: new Map<string, string | null>()
    };

    const payload = buildMatchStatsTransactionPayload(requestWithWrongWinner);

    expect(payload.statEvents.filter((event) => event.teamId === "home-team"))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ matchWon: true })
      ]));
    expect(payload.statEvents.filter((event) => event.teamId === "away-team"))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ matchWon: false })
      ]));
  });

  it("snapshots official resultVersion in every write payload", () => {
    const payload = buildMatchStatsTransactionPayload({
      competitionId: "competition-1",
      matchId: "match-1",
      homePlayers,
      awayPlayers,
      officialMatch: {
        homeTeamId: "home-team",
        awayTeamId: "away-team",
        winnerTeamId: "home-team",
        resultVersion: 11,
        statsVersion: 3
      },
      userIdByParticipant: new Map([
        ["home-1", "user-1"],
        ["home-2", null],
        ["away-1", "user-3"],
        ["away-2", "user-4"]
      ])
    });

    expect(payload.version).toBe(4);
    expect(payload.matchPatch).toEqual({
      playerStats: { home: homePlayers, away: awayPlayers },
      statsVersion: 4,
      statsResultVersion: 11
    });
    expect(payload.statEvents).toHaveLength(4);
    expect(payload.statEvents.every((event) => event.resultVersion === 11)).toBe(true);
    expect(payload.rebuildUserIds).toEqual(["user-1", "user-3", "user-4"]);
  });
});
