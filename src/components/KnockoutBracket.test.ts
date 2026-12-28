import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Match } from "../types/domain";
import { bracketPositions, KnockoutBracket } from "./KnockoutBracket";

it("keeps the original position across rounds and skips undecided slots", () => {
  const positions = bracketPositions({ league: ["a", "b", "c", "d"].map(teamId => ({ teamId })) });
  const matches = [
    { roundOrder: 1, homeTeamId: "a", homeTeamName: "Alpha", awayTeamId: "d", awayTeamName: "Delta" },
    { roundOrder: 2, homeTeamId: "d", homeTeamName: "Delta", awayTeamId: null }
  ].map(row => ({ ...row, id: String(row.roundOrder), stageLabel: String(row.roundOrder), stage: "knockout", pairOrder: 1, leg: 1, status: "scheduled" } as Match));
  const html = renderToStaticMarkup(createElement(KnockoutBracket, {
    overview: true, positions, matches, liveMatchIds: new Set<string>(), canEditResults: false,
    busyAction: null, resultDrafts: {}, onDraftChange() {}, onSaveResult() {}
  }));
  expect(html.match(/4ª<\/span><span class="cup-name" title="Delta"/g)).toHaveLength(2);
  expect(html.match(/class="cup-position"/g)).toHaveLength(3);
  expect(html).toContain("Da definire");
});

it("uses the shootout ranking only for teams with both attempts", () => {
  const positions = bracketPositions({}, { teams: [{ id: "a" }, { id: "b" }, { id: "c" }],
    attempts: { a: { first: 2, second: 3 }, b: { first: 5, second: 4 } } });
  expect([...positions]).toEqual([["b", 1], ["a", 2]]);
});


it("shows both standings in the playoff calendar and keeps initials in other rounds", () => {
  const match = { id: "p", stage: "knockout", roundOrder: 1, pairOrder: 1, leg: 1, status: "scheduled",
    homeTeamId: "a", homeTeamName: "Alpha", awayTeamId: "b", awayTeamName: "Beta" } as Match;
  const calendar = (stageLabel: string) => renderToStaticMarkup(createElement(KnockoutBracket, {
    matches: [{ ...match, stageLabel }], positions: new Map([["a", 9], ["b", 24]]),
    liveMatchIds: new Set<string>(), canEditResults: false, busyAction: null,
    resultDrafts: {}, onDraftChange() {}, onSaveResult() {}
  }));
  const html = calendar("Playoff");
  expect(html).toContain(">9ª</span><strong>Alpha");
  expect(html).toContain(">24ª</span><strong>Beta");
  expect(calendar("Ottavi")).toContain(">AL</span><strong>Alpha");
});
