import { describe, expect, it } from "vitest";
import type { Team } from "../../types/domain";
import {
  generateChampionsKnockoutMatches,
  generateChampionsLeagueMatches,
  hasCompleteQualifications
} from "./championsLeague";

function teams(): Team[] {
  return Array.from({ length: 20 }, (_, index) => ({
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
    const scores = Object.fromEntries(entries.map((team, index) => [team.id, index % 11]));
    expect(hasCompleteQualifications(entries, scores)).toBe(true);
    expect(hasCompleteQualifications(entries.slice(0, 19), scores)).toBe(false);
  });

  it("generates 30 unique matches split into three blocks of ten", () => {
    const entries = teams();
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

    expect(matches).toHaveLength(30);
    expect(pairs.size).toBe(30);
    expect([...appearances.values()]).toEqual(new Array(20).fill(3));
    expect([1, 2, 3].map((block) => matches.filter((match) => match.roundOrder === block).length))
      .toEqual([10, 10, 10]);
    [1, 2, 3].forEach((block) => {
      const teamIds = matches
        .filter((match) => match.roundOrder === block)
        .flatMap((match) => [match.homeTeamId, match.awayTeamId]);
      expect(new Set(teamIds).size).toBe(20);
    });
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
});
