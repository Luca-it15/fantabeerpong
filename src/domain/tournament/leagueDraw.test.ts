import { expect, it } from "vitest";
import { completeDraws, drawQualificationNumber, drawLeagueNumber, rankLeague } from "./leagueDraw";

it("orders by points, wins, qualification total and finally the lower draw", () => {
  const rows = [0,1,2,3,4].map(i => ({
    teamId: String(i), teamName: String(i), groupId: "Girone unico",
    points: i === 4 ? 9 : 6, wins: i === 3 ? 2 : 1, losses: 0,
    matchesPlayed: 2, scored: 0, conceded: 0, difference: 0,
    qualificationScore: 0, tieBreakLabel: null
  }));
  const scores = { "0": 8, "1": 8, "2": 9, "3": 3, "4": 1 };
  expect(rankLeague(rows, scores, {}, false).some(r => r.drawRequired)).toBe(false);
  const ranked = rankLeague(rows, scores, {}, true);
  expect(ranked.filter(r => r.drawRequired).map(r => r.teamId)).toEqual(["0","1"]);
  expect(() => drawLeagueNumber(ranked, {}, "2")).toThrow();
  const first = drawLeagueNumber(ranked, {}, "0", () => .999);
  const draws = drawLeagueNumber(ranked, first, "1", () => 0);
  expect(draws).toEqual({ "0": 5, "1": 1 });
  expect(rankLeague(rows, scores, draws, true).map(r => r.teamId)).toEqual(["4","3","2","1","0"]);
});

it("uses the highest attempt before the number and ignores the order of the attempts", () => {
  const rows = ["A","B"].map(teamId => ({
    teamId, teamName: teamId, groupId: "Girone unico", wins: 2, losses: 1, points: 6,
    matchesPlayed: 3, scored: 0, conceded: 0, difference: 0, qualificationScore: 0, tieBreakLabel: null
  }));
  const rank = (first: number, second: number) => rankLeague(rows, {A:20, B:20}, {A:3, B:12}, true,
    {A:{first, second}, B:{first:16, second:4}});
  expect(rank(12,8)[0].teamId).toBe("B");
  expect(rank(16,4)[0].teamId).toBe("A");
  expect(rank(4,16)[0].teamId).toBe("A");
});

it("draws once per team after two scores, even without any tie", () => {
  const ids = ["A","B"];
  const attempts = { A:{first:0, second:0}, B:{first:9, second:8} };
  const draws = drawQualificationNumber(ids, attempts, {}, "A", () => 0.99);
  expect(draws).toEqual({A:2});
  expect(completeDraws(ids, draws)).toBe(false);
  expect(() => drawQualificationNumber(ids, attempts, draws, "A")).toThrow();
  expect(() => drawQualificationNumber(ids, {B:{first:8}}, draws, "B")).toThrow();
  expect(completeDraws(ids, drawQualificationNumber(ids, attempts, draws, "B"))).toBe(true);
  expect(completeDraws(ids, {A:2,B:2})).toBe(false);
});
