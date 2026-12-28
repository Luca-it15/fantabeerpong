import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DoubleShootout } from "./DoubleShootout";

it.each([30, 31, 32])("keeps the qualification colors for %i teams without declaring eliminations", count => {
  const teams = Array.from({ length: count }, (_, i) => ({
    id: String(i), name: "Team " + i, playerIds: [], playerSummaries: [], groupId: null
  }));
  const attempts = Object.fromEntries(teams.map(({ id }, i) => [id, { first: count - i, second: 0 }]));
  const html = renderToStaticMarkup(createElement(DoubleShootout, { teams, attempts, qualification: true }));
  const colors = Array.from(html.matchAll(/class="shoot-line" data-zone="(\w+)"/g), match => match[1]);
  expect(colors).toEqual([...Array(8).fill("green"), ...Array(16).fill("amber"), ...Array(count - 24).fill("red")]);
  expect(html).not.toMatch(/Eliminat|Ottavi|Playoff/);
});
