import { expect, it } from "vitest";
import { countPlayerWins, type WinningMatch } from "./playerWins";

const win: WinningMatch = { id: "1", status: "completed", stage: "group", homeTeamId: "a", awayTeamId: "b", winnerTeamId: "a" };

it("includes old wins without cup sheets and counts each match only once", () => {
  const away = { ...win, id: "2", homeTeamId: "b", awayTeamId: "a" };
  expect(countPlayerWins([win, away, win], "a", "me")).toBe(2);
});

it("checks the winning lineup for account and linked player IDs", () => {
  const games = ["me", "legacy", "substitute"].map(id => ({
    ...win, id, playerStats: { home: [{ participantId: id }] }
  }));
  expect(countPlayerWins(games, "a", "me", "legacy")).toBe(2);
  expect(countPlayerWins(games, "a", "me")).toBe(1);
});

it("ignores shootouts, byes, losses and scheduled matches", () => {
  expect(countPlayerWins([{ ...win, stage: "shotout" }, { ...win, status: "bye" },
    { ...win, winnerTeamId: "b" }, { ...win, status: "scheduled" }], "a", "me")).toBe(0);
});

it("respects the membership period when individual sheets are missing", () => {
  const games = ["2026-03-01", "2026-03-04", "2026-03-10"].map(id => ({ ...win, id, completedAt: id }));
  expect(countPlayerWins(games, "a", "me", null, {
    startedAt: { toMillis: () => Date.parse("2026-03-02") }, endedAt: "2026-03-06"
  })).toBe(1);
});
