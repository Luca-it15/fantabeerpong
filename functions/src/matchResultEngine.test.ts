import { describe, expect, it } from "vitest";
import {
  applyOfficialResultState,
  buildOfficialMatchState,
  buildResultHistoryEntry,
  resolveServerKnockoutAdvancement,
  type ServerMatch,
  type ServerTeam,
  type ServerTournamentSettings
} from "./matchResultEngine.js";

const now = "2026-06-19T12:00:00.000Z";

function match(overrides: Partial<ServerMatch> = {}): ServerMatch {
  return {
    id: "match-1",
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "Girone A",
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
    resultVersion: 0,
    tableNumber: 1,
    tableOrder: 1,
    ...overrides
  };
}

function team(id: string, name: string, groupId = "Girone A"): ServerTeam {
  return { id, name, groupId };
}

function settings(overrides: Partial<ServerTournamentSettings> = {}): ServerTournamentSettings {
  return {
    format: "knockout",
    matchMode: "single",
    groupsCount: 1,
    teamsAdvancing: 2,
    competitionStage: "knockout",
    finalStageGenerated: true,
    visibleKnockoutRound: 1,
    tableCount: 8,
    tournamentStartedAt: now,
    activeMatchIdsByTable: {
      "1": "match-1",
      "2": "ca",
      "3": "cd",
      "4": "cd-2",
      "5": "ab",
      "6": "bc"
    },
    ...overrides,
    qualificationScores: overrides.qualificationScores ?? {}
  };
}

describe("buildOfficialMatchState", () => {
  it("builds a completed official result and increments its version", () => {
    expect(buildOfficialMatchState({
      match: match(),
      result: { homeScore: 10, awayScore: 6, winnerTeamId: "home" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    })).toMatchObject({
      homeScore: 10,
      awayScore: 6,
      winnerTeamId: "home",
      status: "completed",
      completedAt: now,
      timerStartedAt: null,
      resultVersion: 1,
      resultSource: "admin",
      resultEnteredByUserId: "admin-1",
      resultApprovedByUserId: null,
      resultUpdatedAt: now,
      activeResultProposalId: null,
      resultProposalStatus: null
    });
  });

  it("records proposer and approver for a player-approved result", () => {
    expect(buildOfficialMatchState({
      match: match(),
      result: { homeScore: 5, awayScore: 8, winnerTeamId: "away" },
      source: "player-approved",
      actor: { userId: "away-player" },
      proposal: {
        id: "proposal-1",
        status: "pending",
        proposerUserId: "home-player",
        proposerTeamId: "home"
      },
      completedAt: now
    })).toMatchObject({
      resultSource: "player-approved",
      resultEnteredByUserId: "home-player",
      resultApprovedByUserId: "away-player",
      activeResultProposalId: null,
      resultProposalStatus: "approved"
    });
  });

  it("uses Task 1 validation for invalid official results", () => {
    expect(() => buildOfficialMatchState({
      match: match(),
      result: { homeScore: 4, awayScore: 7, winnerTeamId: "home" },
      source: "marker",
      actor: { userId: "marker-1" },
      completedAt: now
    })).toThrow("match/winner-score-mismatch");
  });
});

describe("buildResultHistoryEntry", () => {
  it("captures old and new values when a completed result is corrected", () => {
    const previous = match({
      homeScore: 10,
      awayScore: 7,
      winnerTeamId: "home",
      status: "completed",
      completedAt: "2026-06-18T10:00:00.000Z",
      resultVersion: 2
    });
    const next = buildOfficialMatchState({
      match: previous,
      result: { homeScore: 6, awayScore: 9, winnerTeamId: "away" },
      source: "marker",
      actor: { userId: "marker-1" },
      completedAt: now
    });

    expect(buildResultHistoryEntry({
      previousMatch: previous,
      nextMatch: next,
      actor: { userId: "marker-1" },
      source: "marker",
      changedAt: now,
      reason: "Correzione referto"
    })).toEqual({
      id: "version-3",
      matchId: "match-1",
      resultVersion: 3,
      previousResult: {
        homeScore: 10,
        awayScore: 7,
        winnerTeamId: "home",
        completedAt: "2026-06-18T10:00:00.000Z"
      },
      nextResult: {
        homeScore: 6,
        awayScore: 9,
        winnerTeamId: "away",
        completedAt: now
      },
      changedByUserId: "marker-1",
      source: "marker",
      reason: "Correzione referto",
      changedAt: now
    });
  });
});

describe("resolveServerKnockoutAdvancement", () => {
  function bracket(): ServerMatch[] {
    return [
      match({
        id: "semi-1-1",
        stage: "knockout",
        stageLabel: "Semifinale",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "b",
        homeTeamName: "A",
        awayTeamName: "B",
        homeScore: 10,
        awayScore: 7,
        winnerTeamId: "a",
        status: "completed",
        nextMatchId: "final-1",
        nextSlot: "home"
      }),
      match({
        id: "semi-2-1",
        stage: "knockout",
        stageLabel: "Semifinale",
        roundOrder: 1,
        pairOrder: 2,
        groupId: null,
        homeTeamId: "c",
        awayTeamId: "d",
        homeTeamName: "C",
        awayTeamName: "D",
        nextMatchId: "final-1",
        nextSlot: "away"
      }),
      match({
        id: "final-1",
        stage: "knockout",
        stageLabel: "Finale",
        roundOrder: 2,
        pairOrder: 1,
        groupId: null,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "Da definire",
        awayTeamName: "Da definire"
      })
    ];
  }

  it("fills the configured slot and leaves unresolved future slots empty", () => {
    const resolved = resolveServerKnockoutAdvancement(bracket());
    expect(resolved.find((item) => item.id === "final-1")).toMatchObject({
      homeTeamId: "a",
      homeTeamName: "A",
      awayTeamId: null,
      status: "bye",
      winnerTeamId: "a"
    });
  });

  it("replaces the old advancing team after a correction", () => {
    const withOldWinner = resolveServerKnockoutAdvancement(bracket());
    const corrected = withOldWinner.map((item) => item.id === "semi-1-1"
      ? {
          ...item,
          homeScore: 6,
          awayScore: 9,
          winnerTeamId: "b"
        }
      : item);

    expect(resolveServerKnockoutAdvancement(corrected).find((item) => item.id === "final-1"))
      .toMatchObject({ homeTeamId: "b", homeTeamName: "B", awayTeamId: null });
  });

  it("invalidates a completed final and every dependent descendant after a semifinal correction", () => {
    const matches = [
      match({
        id: "semi-1",
        stage: "knockout",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "b",
        homeTeamName: "A",
        awayTeamName: "B",
        homeScore: 10,
        awayScore: 6,
        winnerTeamId: "a",
        status: "completed",
        nextMatchId: "final-1",
        nextSlot: "home"
      }),
      match({
        id: "semi-2",
        stage: "knockout",
        groupId: null,
        pairOrder: 2,
        homeTeamId: "c",
        awayTeamId: "d",
        homeTeamName: "C",
        awayTeamName: "D",
        homeScore: 10,
        awayScore: 7,
        winnerTeamId: "c",
        status: "completed",
        nextMatchId: "final-1",
        nextSlot: "away"
      }),
      match({
        id: "final-1",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        homeTeamId: "a",
        awayTeamId: "c",
        homeTeamName: "A",
        awayTeamName: "C",
        homeScore: 10,
        awayScore: 8,
        winnerTeamId: "a",
        status: "completed",
        completedAt: "2026-06-18T10:00:00.000Z",
        nextMatchId: "super-final-1",
        nextSlot: "home"
      }),
      match({
        id: "super-final-1",
        stage: "knockout",
        groupId: null,
        roundOrder: 3,
        homeTeamId: "a",
        awayTeamId: "z",
        homeTeamName: "A",
        awayTeamName: "Z",
        homeScore: 10,
        awayScore: 4,
        winnerTeamId: "a",
        status: "completed",
        completedAt: "2026-06-18T11:00:00.000Z"
      })
    ];
    const corrected = matches.map((item) => item.id === "semi-1"
      ? {
          ...item,
          homeScore: 5,
          awayScore: 10,
          winnerTeamId: "b"
        }
      : item);

    const result = resolveServerKnockoutAdvancement(corrected);

    expect(result.find((item) => item.id === "final-1")).toMatchObject({
      homeTeamId: "b",
      awayTeamId: "c",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled",
      completedAt: null
    });
    expect(result.find((item) => item.id === "super-final-1")).toMatchObject({
      homeTeamId: null,
      awayTeamId: "z",
      homeScore: null,
      awayScore: null,
      winnerTeamId: "z",
      status: "bye",
      completedAt: null
    });
  });

  it("matches the exact target series without colliding pair 1 with pair 10", () => {
    const result = resolveServerKnockoutAdvancement([
      match({
        id: "ko-1-1-1",
        stage: "knockout",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "b",
        homeTeamName: "A",
        awayTeamName: "B",
        homeScore: 10,
        awayScore: 4,
        winnerTeamId: "a",
        status: "completed",
        nextMatchId: "ko-2-1-1",
        nextSlot: "home"
      }),
      match({
        id: "ko-2-1-1",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        pairOrder: 1,
        homeTeamId: null,
        awayTeamId: "c",
        homeTeamName: "Da definire",
        awayTeamName: "C"
      }),
      match({
        id: "ko-2-10-1",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        pairOrder: 10,
        homeTeamId: "x",
        awayTeamId: "y",
        homeTeamName: "X",
        awayTeamName: "Y"
      })
    ]);

    expect(result.find((item) => item.id === "ko-2-1-1")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: "c"
    });
    expect(result.find((item) => item.id === "ko-2-10-1")).toMatchObject({
      homeTeamId: "x",
      awayTeamId: "y"
    });
  });

  it("does not mutate inputs and preserves their order", () => {
    const input = bracket().reverse();
    const snapshot = structuredClone(input);

    const result = resolveServerKnockoutAdvancement(input);

    expect(input).toEqual(snapshot);
    expect(result.map((item) => item.id)).toEqual(input.map((item) => item.id));
  });

  it("inverts propagated slots in a double target series and clears both legs after correction", () => {
    const matches = [
      match({
        id: "semi-1-1",
        stage: "knockout",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "b",
        homeTeamName: "A",
        awayTeamName: "B",
        homeScore: 10,
        awayScore: 5,
        winnerTeamId: "a",
        status: "completed",
        nextMatchId: "final-1-1",
        nextSlot: "home"
      }),
      match({
        id: "semi-1-2",
        stage: "knockout",
        groupId: null,
        leg: 2,
        homeTeamId: "b",
        awayTeamId: "a",
        homeTeamName: "B",
        awayTeamName: "A",
        homeScore: 4,
        awayScore: 10,
        winnerTeamId: "a",
        status: "completed",
        nextMatchId: "final-1-1",
        nextSlot: "home"
      }),
      match({
        id: "semi-2-1",
        stage: "knockout",
        groupId: null,
        pairOrder: 2,
        homeTeamId: "c",
        awayTeamId: "d",
        homeTeamName: "C",
        awayTeamName: "D",
        homeScore: 10,
        awayScore: 6,
        winnerTeamId: "c",
        status: "completed",
        nextMatchId: "final-1-1",
        nextSlot: "away"
      }),
      match({
        id: "semi-2-2",
        stage: "knockout",
        groupId: null,
        pairOrder: 2,
        leg: 2,
        homeTeamId: "d",
        awayTeamId: "c",
        homeTeamName: "D",
        awayTeamName: "C",
        homeScore: 3,
        awayScore: 10,
        winnerTeamId: "c",
        status: "completed",
        nextMatchId: "final-1-1",
        nextSlot: "away"
      }),
      match({
        id: "final-1-1",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "Da definire",
        awayTeamName: "Da definire"
      }),
      match({
        id: "final-1-2",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        leg: 2,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "Da definire",
        awayTeamName: "Da definire"
      })
    ];

    const populated = resolveServerKnockoutAdvancement(matches);
    expect(populated.find((item) => item.id === "final-1-1")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: "c",
      homeTeamName: "A",
      awayTeamName: "C"
    });
    expect(populated.find((item) => item.id === "final-1-2")).toMatchObject({
      homeTeamId: "c",
      awayTeamId: "a",
      homeTeamName: "C",
      awayTeamName: "A"
    });

    const completedFinal = populated.map((item) => item.id.startsWith("final-1-")
      ? {
          ...item,
          homeScore: 10,
          awayScore: 7,
          winnerTeamId: item.homeTeamId,
          status: "completed" as const,
          completedAt: "2026-06-18T10:00:00.000Z"
        }
      : item);
    const corrected = completedFinal.map((item) => {
      if (item.id === "semi-1-1") {
        return { ...item, homeScore: 4, awayScore: 10, winnerTeamId: "b" };
      }
      if (item.id === "semi-1-2") {
        return { ...item, homeScore: 10, awayScore: 5, winnerTeamId: "b" };
      }
      return item;
    });

    const repopulated = resolveServerKnockoutAdvancement(corrected);
    expect(repopulated.find((item) => item.id === "final-1-1")).toMatchObject({
      homeTeamId: "b",
      awayTeamId: "c",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled",
      completedAt: null
    });
    expect(repopulated.find((item) => item.id === "final-1-2")).toMatchObject({
      homeTeamId: "c",
      awayTeamId: "b",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled",
      completedAt: null
    });
  });
});

describe("applyOfficialResultState", () => {
  it("supersedes a pending proposal on direct save", () => {
    const result = applyOfficialResultState({
      settings: settings(),
      matches: [match({
        activeResultProposalId: "proposal-1",
        resultProposalStatus: "pending"
      })],
      teams: [team("home", "Home"), team("away", "Away")],
      matchId: "match-1",
      result: { homeScore: 10, awayScore: 4, winnerTeamId: "home" },
      source: "admin",
      actor: { userId: "admin-1" },
      proposal: {
        id: "proposal-1",
        status: "pending",
        proposerUserId: "home-player",
        proposerTeamId: "home"
      },
      completedAt: now
    });

    expect(result.proposalPatch).toEqual({
      status: "superseded",
      resolvedAt: now,
      resolvedByUserId: "admin-1"
    });
    expect(result.matches[0]).toMatchObject({
      activeResultProposalId: null,
      resultProposalStatus: "superseded"
    });
    expect(result.historyEntry).toBeNull();
  });

  it("returns history when correcting an official result", () => {
    const result = applyOfficialResultState({
      settings: settings(),
      matches: [match({
        homeScore: 10,
        awayScore: 5,
        winnerTeamId: "home",
        status: "completed",
        completedAt: "2026-06-18T10:00:00.000Z",
        resultVersion: 1
      })],
      teams: [team("home", "Home"), team("away", "Away")],
      matchId: "match-1",
      result: { homeScore: 4, awayScore: 8, winnerTeamId: "away" },
      source: "marker",
      actor: { userId: "marker-1" },
      completedAt: now,
      correctionReason: "Referto invertito"
    });

    expect(result.historyEntry).toMatchObject({
      resultVersion: 2,
      previousResult: { winnerTeamId: "home" },
      nextResult: { winnerTeamId: "away" },
      reason: "Referto invertito"
    });
  });

  it("does not require shotouts when only the teams from 17th to 20th are tied", () => {
    const teams = Array.from({ length: 20 }, (_, index) =>
      team(`t${String(index + 1).padStart(2, "0")}`, `Team ${index + 1}`)
    );
    const groupMatches = Array.from({ length: 10 }, (_, index) => {
      const home = teams[index * 2];
      const away = teams[index * 2 + 1];
      return match({
        id: `group-${index + 1}`,
        pairOrder: index + 1,
        homeTeamId: home.id,
        awayTeamId: away.id,
        homeTeamName: home.name,
        awayTeamName: away.name,
        homeScore: index === 0 ? null : 0,
        awayScore: index === 0 ? null : 0,
        winnerTeamId: null,
        status: index === 0 ? "scheduled" : "completed"
      });
    });
    const qualificationScores = Object.fromEntries(
      teams.map((entry, index) => [entry.id, index < 16 ? 20 - index : 0])
    );

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null,
        activeMatchIdsByTable: { "1": "group-1" },
        qualificationScores
      }),
      matches: groupMatches,
      teams,
      matchId: "group-1",
      result: { homeScore: 6, awayScore: 1, winnerTeamId: "t01" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.filter((item) => item.stage === "shotout")).toEqual([]);
  });

  it("synchronizes required individual shotouts and competition stage", () => {
    const teams = [
      team("a", "A"),
      team("b", "B"),
      team("c", "C")
    ];
    const groupMatches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B", homeScore: 6, awayScore: 2, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc", pairOrder: 2, homeTeamId: "b", awayTeamId: "c", homeTeamName: "B", awayTeamName: "C", homeScore: 6, awayScore: 3, winnerTeamId: "b", status: "completed" }),
      match({ id: "ca", pairOrder: 3, homeTeamId: "c", awayTeamId: "a", homeTeamName: "C", awayTeamName: "A" })
    ];

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null
      }),
      matches: groupMatches,
      teams,
      matchId: "ca",
      result: { homeScore: 6, awayScore: 4, winnerTeamId: "c" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.filter((item) => item.stage === "shotout")).toHaveLength(3);
    expect(result.matches.filter((item) => item.stage === "shotout").map((item) => item.homeTeamId))
      .toEqual(["a", "b", "c"]);
    expect(result.competitionPatch).toMatchObject({
      competitionStage: "shotout",
      visibleKnockoutRound: null,
      finalStageGenerated: false
    });
  });

  it("does not require shotouts when equal league points have different qualification scores", () => {
    const teams = [
      team("a", "Alpha"),
      team("b", "Beta"),
      team("c", "Gamma")
    ];
    const matches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "Alpha", awayTeamName: "Beta", homeScore: 6, awayScore: 1, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc", homeTeamId: "b", awayTeamId: "c", homeTeamName: "Beta", awayTeamName: "Gamma", homeScore: 6, awayScore: 1, winnerTeamId: "b", status: "completed" }),
      match({ id: "ca", homeTeamId: "c", awayTeamId: "a", homeTeamName: "Gamma", awayTeamName: "Alpha", homeScore: 6, awayScore: 1, winnerTeamId: "c", status: "completed" })
    ];
    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null,
        activeMatchIdsByTable: { "1": "ca" },
        qualificationScores: { a: 10, b: 5, c: 1 }
      }),
      matches: matches.map((item) => item.id === "ca" ? { ...item, status: "scheduled", homeScore: null, awayScore: null, winnerTeamId: null } : item),
      teams,
      matchId: "ca",
      result: { homeScore: 6, awayScore: 1, winnerTeamId: "c" },
      actor: { userId: "admin" },
      source: "admin",
      completedAt: "2026-06-20T12:00:00.000Z"
    });

    expect(result.matches.filter((item) => item.stage === "shotout").map((item) => item.homeTeamId))
      .toEqual([]);
  });

  it("hydrates final-stage seeds when groups finish without a shotout", () => {
    const teams = [
      team("a", "A"),
      team("b", "B"),
      team("c", "C"),
      team("d", "D")
    ];
    const matches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B", homeScore: 6, awayScore: 2, winnerTeamId: "a", status: "completed" }),
      match({ id: "ac", pairOrder: 2, homeTeamId: "a", awayTeamId: "c", homeTeamName: "A", awayTeamName: "C", homeScore: 6, awayScore: 1, winnerTeamId: "a", status: "completed" }),
      match({ id: "ad", pairOrder: 3, homeTeamId: "a", awayTeamId: "d", homeTeamName: "A", awayTeamName: "D", homeScore: 6, awayScore: 0, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc", pairOrder: 4, homeTeamId: "b", awayTeamId: "c", homeTeamName: "B", awayTeamName: "C", homeScore: 6, awayScore: 4, winnerTeamId: "b", status: "completed" }),
      match({ id: "bd", pairOrder: 5, homeTeamId: "b", awayTeamId: "d", homeTeamName: "B", awayTeamName: "D", homeScore: 6, awayScore: 3, winnerTeamId: "b", status: "completed" }),
      match({ id: "cd", pairOrder: 6, homeTeamId: "c", awayTeamId: "d", homeTeamName: "C", awayTeamName: "D" }),
      match({
        id: "ko-1-1-1",
        stage: "knockout",
        stageLabel: "Finale",
        groupId: null,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "1 posto Girone A",
        awayTeamName: "2 posto Girone A",
        homeSeedLabel: "1 posto Girone A",
        awaySeedLabel: "2 posto Girone A"
      })
    ];

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null
      }),
      matches,
      teams,
      matchId: "cd",
      result: { homeScore: 6, awayScore: 2, winnerTeamId: "c" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.find((item) => item.id === "ko-1-1-1")).toMatchObject({
      homeTeamId: "a",
      homeTeamName: "A",
      awayTeamId: "b",
      awayTeamName: "B",
      status: "scheduled"
    });
    expect(result.matches.some((item) => item.stage === "shotout")).toBe(false);
    expect(result.competitionPatch).toMatchObject({
      competitionStage: "groups",
      visibleKnockoutRound: null,
      finalStageGenerated: false
    });
  });

  it("aggregates every head-to-head leg before selecting qualified teams", () => {
    const teams = [
      team("a", "A"),
      team("b", "B"),
      team("c", "C"),
      team("d", "D")
    ];
    const matches = [
      match({ id: "ab-1", leg: 1, homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B", homeScore: 5, awayScore: 6, winnerTeamId: "b", status: "completed" }),
      match({ id: "ab-2", leg: 2, homeTeamId: "b", awayTeamId: "a", homeTeamName: "B", awayTeamName: "A", homeScore: 0, awayScore: 6, winnerTeamId: "a", status: "completed" }),
      match({ id: "ac-1", pairOrder: 2, homeTeamId: "a", awayTeamId: "c", homeTeamName: "A", awayTeamName: "C", homeScore: 6, awayScore: 1, winnerTeamId: "a", status: "completed" }),
      match({ id: "ac-2", pairOrder: 2, leg: 2, homeTeamId: "c", awayTeamId: "a", homeTeamName: "C", awayTeamName: "A", homeScore: 3, awayScore: 6, winnerTeamId: "a", status: "completed" }),
      match({ id: "ad-1", pairOrder: 3, homeTeamId: "a", awayTeamId: "d", homeTeamName: "A", awayTeamName: "D", homeScore: 6, awayScore: 2, winnerTeamId: "a", status: "completed" }),
      match({ id: "ad-2", pairOrder: 3, leg: 2, homeTeamId: "d", awayTeamId: "a", homeTeamName: "D", awayTeamName: "A", homeScore: 4, awayScore: 6, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc-1", pairOrder: 4, homeTeamId: "b", awayTeamId: "c", homeTeamName: "B", awayTeamName: "C", homeScore: 6, awayScore: 2, winnerTeamId: "b", status: "completed" }),
      match({ id: "bc-2", pairOrder: 4, leg: 2, homeTeamId: "c", awayTeamId: "b", homeTeamName: "C", awayTeamName: "B", homeScore: 5, awayScore: 6, winnerTeamId: "b", status: "completed" }),
      match({ id: "bd-1", pairOrder: 5, homeTeamId: "b", awayTeamId: "d", homeTeamName: "B", awayTeamName: "D", homeScore: 6, awayScore: 1, winnerTeamId: "b", status: "completed" }),
      match({ id: "bd-2", pairOrder: 5, leg: 2, homeTeamId: "d", awayTeamId: "b", homeTeamName: "D", awayTeamName: "B", homeScore: 2, awayScore: 6, winnerTeamId: "b", status: "completed" }),
      match({ id: "cd-1", pairOrder: 6, homeTeamId: "c", awayTeamId: "d", homeTeamName: "C", awayTeamName: "D", homeScore: 6, awayScore: 0, winnerTeamId: "c", status: "completed" }),
      match({ id: "cd-2", pairOrder: 6, leg: 2, homeTeamId: "d", awayTeamId: "c", homeTeamName: "D", awayTeamName: "C" }),
      match({
        id: "ko-1-1-1",
        stage: "knockout",
        stageLabel: "Finale",
        groupId: null,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "1 posto Girone A",
        awayTeamName: "2 posto Girone A",
        homeSeedLabel: "1 posto Girone A",
        awaySeedLabel: "2 posto Girone A"
      })
    ];

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        matchMode: "double",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null,
        qualificationScores: { a: 10, b: 9, c: 8, d: 7 }
      }),
      matches,
      teams,
      matchId: "cd-2",
      result: { homeScore: 6, awayScore: 1, winnerTeamId: "d" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.find((item) => item.id === "ko-1-1-1")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: "b"
    });
    expect(result.matches.filter((item) => item.stage === "shotout").map((item) => item.homeTeamId))
      .toEqual([]);
  });

  it("resets a completed knockout series when qualified participants change", () => {
    const teams = [
      team("a", "A"),
      team("b", "B"),
      team("c", "C"),
      team("d", "D")
    ];
    const matches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B", homeScore: 6, awayScore: 2, winnerTeamId: "a", status: "completed" }),
      match({ id: "ac", pairOrder: 2, homeTeamId: "a", awayTeamId: "c", homeTeamName: "A", awayTeamName: "C", homeScore: 6, awayScore: 1, winnerTeamId: "a", status: "completed" }),
      match({ id: "ad", pairOrder: 3, homeTeamId: "a", awayTeamId: "d", homeTeamName: "A", awayTeamName: "D", homeScore: 6, awayScore: 0, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc", pairOrder: 4, homeTeamId: "b", awayTeamId: "c", homeTeamName: "B", awayTeamName: "C", homeScore: 6, awayScore: 4, winnerTeamId: "b", status: "completed" }),
      match({ id: "bd", pairOrder: 5, homeTeamId: "b", awayTeamId: "d", homeTeamName: "B", awayTeamName: "D", homeScore: 6, awayScore: 3, winnerTeamId: "b", status: "completed" }),
      match({ id: "cd", pairOrder: 6, homeTeamId: "c", awayTeamId: "d", homeTeamName: "C", awayTeamName: "D" }),
      match({
        id: "ko-1-1-1",
        stage: "knockout",
        stageLabel: "Finale",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "c",
        homeTeamName: "A",
        awayTeamName: "C",
        homeSeedLabel: "1 posto Girone A",
        awaySeedLabel: "2 posto Girone A",
        homeScore: 10,
        awayScore: 5,
        winnerTeamId: "a",
        status: "completed",
        completedAt: "2026-06-18T10:00:00.000Z"
      })
    ];

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null
      }),
      matches,
      teams,
      matchId: "cd",
      result: { homeScore: 6, awayScore: 2, winnerTeamId: "c" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.find((item) => item.id === "ko-1-1-1")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: "b",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled",
      completedAt: null
    });
  });

  it("creates and propagates a bye when only one qualified seed is available", () => {
    const teams = [
      team("a", "A"),
      team("b", "B")
    ];
    const matches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B" }),
      match({
        id: "semi-1",
        stage: "knockout",
        stageLabel: "Semifinale",
        groupId: null,
        homeTeamId: null,
        awayTeamId: null,
        homeTeamName: "1 posto Girone A",
        awayTeamName: "2 posto Girone B",
        homeSeedLabel: "1 posto Girone A",
        awaySeedLabel: "2 posto Girone B",
        nextMatchId: "final-1",
        nextSlot: "home"
      }),
      match({
        id: "final-1",
        stage: "knockout",
        stageLabel: "Finale",
        roundOrder: 2,
        groupId: null,
        homeTeamId: null,
        awayTeamId: "z",
        homeTeamName: "Da definire",
        awayTeamName: "Z"
      })
    ];

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null
      }),
      matches,
      teams,
      matchId: "ab",
      result: { homeScore: 6, awayScore: 2, winnerTeamId: "a" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(result.matches.find((item) => item.id === "semi-1")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: null,
      homeScore: null,
      awayScore: null,
      winnerTeamId: "a",
      status: "bye",
      completedAt: null
    });
    expect(result.matches.find((item) => item.id === "final-1")).toMatchObject({
      homeTeamId: "a",
      homeTeamName: "A",
      awayTeamId: "z",
      status: "scheduled",
      winnerTeamId: null
    });
  });

  it("recalculates qualified teams and invalidates obsolete knockout descendants after final generation", () => {
    const teams = [
      team("a", "A"),
      team("b", "B"),
      team("c", "C"),
      team("d", "D")
    ];
    const matches = [
      match({ id: "ab", homeTeamId: "a", awayTeamId: "b", homeTeamName: "A", awayTeamName: "B", homeScore: 6, awayScore: 1, winnerTeamId: "a", status: "completed" }),
      match({ id: "ac", pairOrder: 2, homeTeamId: "a", awayTeamId: "c", homeTeamName: "A", awayTeamName: "C", homeScore: 6, awayScore: 2, winnerTeamId: "a", status: "completed" }),
      match({ id: "ad", pairOrder: 3, homeTeamId: "a", awayTeamId: "d", homeTeamName: "A", awayTeamName: "D", homeScore: 6, awayScore: 3, winnerTeamId: "a", status: "completed" }),
      match({ id: "bc", pairOrder: 4, homeTeamId: "b", awayTeamId: "c", homeTeamName: "B", awayTeamName: "C", homeScore: 6, awayScore: 5, winnerTeamId: "b", status: "completed" }),
      match({ id: "bd", pairOrder: 5, homeTeamId: "b", awayTeamId: "d", homeTeamName: "B", awayTeamName: "D", homeScore: 6, awayScore: 4, winnerTeamId: "b", status: "completed" }),
      match({ id: "cd", pairOrder: 6, homeTeamId: "c", awayTeamId: "d", homeTeamName: "C", awayTeamName: "D", homeScore: 6, awayScore: 0, winnerTeamId: "c", status: "completed" }),
      match({
        id: "semi-seeded",
        stage: "knockout",
        groupId: null,
        homeTeamId: "a",
        awayTeamId: "b",
        homeTeamName: "A",
        awayTeamName: "B",
        homeSeedLabel: "1 posto Girone A",
        awaySeedLabel: "2 posto Girone A",
        homeScore: 10,
        awayScore: 4,
        winnerTeamId: "a",
        status: "completed",
        completedAt: "2026-06-18T10:00:00.000Z",
        nextMatchId: "final-generated",
        nextSlot: "home"
      }),
      match({
        id: "final-generated",
        stage: "knockout",
        groupId: null,
        roundOrder: 2,
        homeTeamId: "a",
        awayTeamId: "z",
        homeTeamName: "A",
        awayTeamName: "Z",
        homeScore: 10,
        awayScore: 7,
        winnerTeamId: "a",
        status: "completed",
        completedAt: "2026-06-18T11:00:00.000Z"
      })
    ];
    const snapshot = structuredClone(matches);

    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "knockout",
        finalStageGenerated: true,
        visibleKnockoutRound: 1
      }),
      matches,
      teams,
      matchId: "bc",
      result: { homeScore: 2, awayScore: 6, winnerTeamId: "c" },
      source: "admin",
      actor: { userId: "admin-1" },
      completedAt: now
    });

    expect(matches).toEqual(snapshot);
    expect(result.matches.find((item) => item.id === "semi-seeded")).toMatchObject({
      homeTeamId: "a",
      awayTeamId: "c",
      homeScore: null,
      awayScore: null,
      winnerTeamId: null,
      status: "scheduled",
      completedAt: null
    });
    expect(result.matches.find((item) => item.id === "final-generated")).toMatchObject({
      homeTeamId: null,
      awayTeamId: "z",
      homeScore: null,
      awayScore: null,
      winnerTeamId: "z",
      status: "bye",
      completedAt: null
    });
    expect(result.competitionPatch).toMatchObject({
      activeMatchIdsByTable: { "1": "semi-seeded" }
    });
    expect(result.matches.map((item) => item.id)).toEqual(matches.map((item) => item.id));
  });

  it("rejects the first result of a non-live match", () => {
    expect(() => applyOfficialResultState({
      settings: settings({ activeMatchIdsByTable: {} }),
      matches: [match()],
      teams: [team("home", "Home"), team("away", "Away")],
      matchId: "match-1",
      result: { homeScore: 6, awayScore: 2, winnerTeamId: "home" },
      source: "admin",
      actor: { userId: "admin" },
      completedAt: now
    })).toThrow("match/not-live");
  });

  it("moves live to the next compatible match after a result", () => {
    const matches = [
      match({ id: "m1", tableNumber: 1, tableOrder: 1, homeTeamId: "a", awayTeamId: "b" }),
      match({ id: "m2", tableNumber: 2, tableOrder: 1, homeTeamId: "c", awayTeamId: "d" }),
      match({ id: "m3", tableNumber: 1, tableOrder: 2, homeTeamId: "c", awayTeamId: "e" }),
      match({ id: "m4", tableNumber: 1, tableOrder: 3, homeTeamId: "f", awayTeamId: "g" })
    ];
    const result = applyOfficialResultState({
      settings: settings({
        format: "groups",
        competitionStage: "groups",
        finalStageGenerated: false,
        visibleKnockoutRound: null,
        tableCount: 2,
        activeMatchIdsByTable: { "1": "m1", "2": "m2" }
      }),
      matches,
      teams: [],
      matchId: "m1",
      result: { homeScore: 6, awayScore: 2, winnerTeamId: "a" },
      source: "admin",
      actor: { userId: "admin" },
      completedAt: now
    });

    expect(result.competitionPatch).toMatchObject({
      activeMatchIdsByTable: { "1": "m4", "2": "m2" }
    });
  });
});
