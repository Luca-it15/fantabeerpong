import { describe, expect, it } from "vitest";
import type { Team } from "../../types/domain";
import {
  generateChampionsKnockoutMatches,
  generateChampionsLeagueMatches,
  hasCompleteQualifications,
  getChampionsEliminationError,
  getChampionsQualifiedCount
} from "./championsLeague";

function teams(count = 20): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `team-${index + 1}`,
    name: `Team ${String(index + 1).padStart(2, "0")}`,
    playerIds: [],
    playerSummaries: [],
    groupId: null
  }));
}

describe("Champions league phase", () => {
  it("requires 20 complete qualification scores", () => {
    const entries = teams();
    const scores = Object.fromEntries(entries.map((team, index) => [team.id, index * 3]));
    expect(hasCompleteQualifications(entries, scores)).toBe(true);
    expect(hasCompleteQualifications(entries.slice(0, 19), scores)).toBe(false);
    expect(hasCompleteQualifications(entries, { ...scores, [entries[0].id]: -1 })).toBe(false);
    expect(hasCompleteQualifications(entries, { ...scores, [entries[0].id]: 12.5 })).toBe(false);
  });

  it.each([20, 30, 32])("generates three blocks of unique pairings for %i teams", count => {
    const entries = teams(count);
    const scores = Object.fromEntries(entries.map((team, index) => [team.id, 10 - (index % 11)]));
    const matches = generateChampionsLeagueMatches(entries, scores);
    const appearances = new Map<string, number>();
    const pairs = new Set<string>();

    matches.forEach((match) => {
      const ids = [match.homeTeamId, match.awayTeamId].sort().join(":");
      pairs.add(ids);
      appearances.set(match.homeTeamId as string, (appearances.get(match.homeTeamId as string) ?? 0) + 1);
      appearances.set(match.awayTeamId as string, (appearances.get(match.awayTeamId as string) ?? 0) + 1);
    });

    expect(matches).toHaveLength(count * 3 / 2);
    expect(pairs.size).toEqual(count * 3 / 2);
    expect([...appearances.values()]).toEqual(new Array(count).fill(3));
    expect([1, 2, 3].map((block) => matches.filter((match) => match.roundOrder === block).length))
      .toEqual(Array(3).fill(count / 2));
    [1, 2, 3].forEach((block) => {
      const teamIds = matches
        .filter((match) => match.roundOrder === block)
        .flatMap((match) => [match.homeTeamId, match.awayTeamId]);
      expect(new Set(teamIds).size).toBe(count);
    });
  });

  it("gives all 31 teams four distinct opponents and no overlapping fixtures", () => {
    const entries = teams(31);
    const matches = generateChampionsLeagueMatches(entries, Object.fromEntries(entries.map((team,i) => [team.id,31-i])));
    expect(matches).toHaveLength(62);
    for (const team of entries) {
      const games = matches.filter(m => m.homeTeamId === team.id || m.awayTeamId === team.id);
      expect(games).toHaveLength(4);
      expect(new Set(games.map(m => m.roundOrder)).size).toBe(4);
      const opponents = new Set(games.map(m => m.homeTeamId === team.id ? m.awayTeamId : m.homeTeamId));
      expect(opponents.size).toBe(4);
      expect(opponents.has(team.id)).toBe(false);
      expect(opponents.has(null)).toBe(false);
    }
  });

  it("creates the requested single-leg round-of-16 bracket", () => {
    const entries = teams();
    const standings = entries.map((team, index) => ({
      teamId: team.id,
      teamName: team.name,
      groupId: "Girone unico",
      wins: 0,
      losses: 0,
      points: 0,
      matchesPlayed: 3,
      scored: 0,
      conceded: 0,
      difference: 0,
      qualificationScore: 20 - index,
      tieBreakLabel: null
    }));
    const matches = generateChampionsKnockoutMatches(standings, entries);
    const roundOf16 = matches.filter((match) => match.roundOrder === 1);

    expect(matches).toHaveLength(15);
    expect(roundOf16).toHaveLength(8);
    expect(roundOf16.map((match) => [match.homeTeamId, match.awayTeamId])).toEqual([
      ["team-1", "team-16"],
      ["team-8", "team-9"],
      ["team-5", "team-12"],
      ["team-4", "team-13"],
      ["team-6", "team-11"],
      ["team-3", "team-14"],
      ["team-7", "team-10"],
      ["team-2", "team-15"]
    ]);
    expect(matches.every((match) => match.leg === 1)).toBe(true);
    expect(roundOf16.slice(0, 2).map((match) => match.nextMatchId)).toEqual([
      "ko-2-1-1",
      "ko-2-1-1"
    ]);
  });
  it.each([2, 5, 15, 17, 24, 30, 32])("builds a seeded bracket for %i qualifiers", qualified => {
    const entries = teams(32);
    const standings = entries.map(team => ({ teamId: team.id }));
    const eliminated = entries.length - qualified;
    expect(getChampionsEliminationError(eliminated, entries.length)).toBeNull();
    expect(getChampionsQualifiedCount(entries.length, eliminated)).toBe(qualified);
    const bracket = generateChampionsKnockoutMatches(standings, entries, qualified);
    const opening = bracket.filter(match => match.roundOrder === 1);
    const byes = opening.filter(match => match.status === "bye");
    const directSeeds = entries.slice(0, opening.length * 2 - qualified).map(team => team.id);
    expect(new Set(byes.map(match => match.winnerTeamId))).toEqual(new Set(directSeeds));
    expect(bracket.filter(match => match.status !== "bye")).toHaveLength(qualified - 1);
    expect(new Set(opening.flatMap(match => [match.homeTeamId, match.awayTeamId]).filter(Boolean)))
      .toEqual(new Set(entries.slice(0, qualified).map(team => team.id)));
    for (const bye of byes) {
      const next = bracket.find(match => match.id === bye.nextMatchId);
      expect(next?.[bye.nextSlot === "home" ? "homeTeamId" : "awayTeamId"]).toBe(bye.winnerTeamId);
      expect(next?.status).toBe("scheduled");
    }
  });
});
