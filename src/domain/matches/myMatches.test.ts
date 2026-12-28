import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MyMatchesPage } from "../../features/matches/MyMatchesPage";
import { describe, expect, it } from "vitest";
import type { AppUser, Match, Team } from "../../types/domain";
import {
  buildMyMatchRows,
  canShowMyMatchesTab,
  personalQualification
} from "./myMatches";

const user: AppUser = {
  uid: "user-home",
  email: "home@example.com",
  displayName: "Home player",
  role: "player",
  participationType: "player",
  linkedLegacyPlayerId: "legacy-home"
};

const team: Team = {
  id: "home",
  name: "Home",
  playerIds: ["legacy-home", "legacy-mate"],
  playerSummaries: [],
  groupId: "group-a",
  memberIds: [],
  memberSnapshots: [],
  status: "complete",
  usedInCompetition: true
};

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "match-1",
    stage: "group",
    stageLabel: "Girone A",
    roundOrder: 1,
    pairOrder: 1,
    leg: 1,
    groupId: "group-a",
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
    tableNumber: null,
    tableOrder: null,
    ...overrides
  };
}

describe("canShowMyMatchesTab", () => {
  it("shows the tab to a player in a complete legacy-linked team once a match is assigned", () => {
    expect(canShowMyMatchesTab(user, user, team, [match()])).toBe(true);
  });

  it("shows qualifications and matches to a solo member of an admitted team", () => {
    const solo = { ...team, status: "recruiting" as const, memberIds: [user.uid], playerIds: [user.uid] };
    expect(canShowMyMatchesTab(user, user, solo, [], true)).toBe(true);
    expect(canShowMyMatchesTab(user, user, solo, [match()])).toBe(true);
  });

  it("hides the tab from viewers, excluded teams, and calendars without assigned team matches", () => {
    expect(canShowMyMatchesTab({ uid: user.uid }, { ...user, participationType: "viewer" }, team, [match()])).toBe(false);
    expect(canShowMyMatchesTab(user, user, { ...team, status: "excluded" }, [match()])).toBe(false);
    expect(canShowMyMatchesTab(user, user, team, [match({ homeTeamId: "other" })])).toBe(false);
  });
});

it("shows qualifications before the schedule only to eligible members", () => {
  expect(canShowMyMatchesTab(user, user, team, [], true)).toBe(true);
  expect(canShowMyMatchesTab({ uid: "other" }, { ...user, linkedLegacyPlayerId: null }, team, [], true)).toBe(false);
});

it("shows only assigned games and gives official results priority over stale live IDs", () => {
  const rows = buildMyMatchRows([
    match(), match({ id: "next", homeTeamId: "away", awayTeamId: "home" }),
    match({ id: "done", status: "completed", winnerTeamId: "home" }),
    match({ id: "other", homeTeamId: "other" }), match({ id: "bye", status: "bye" })
  ], "home", new Set(["match-1", "done"]));
  expect(rows.map(row => row.state)).toEqual(["live", "scheduled", "completed"]);
  expect(rows[2].match.winnerTeamId).toBe("home");
});

const base = { format: "groups" as const, qualificationScores: { home: 0, away: 20 } };
it("distinguishes zero from missing scores and hides qualifications for knockout", () => {
  expect(personalQualification(base, "home")).toEqual({ total: 0 });
  expect(personalQualification(base, "unknown")?.total).toBeUndefined();
  expect(personalQualification({ ...base, format: "knockout" }, "home")).toBeNull();
});
it("totals both attempts only when complete and includes the team's draw", () => {
  const settings = { ...base, doubleQualification: true, leagueDraws: { home: 3 },
    shootoutAttempts: { home: { first: 16, second: 4 }, away: { first: 0 } } };
  expect(personalQualification(settings, "home")).toEqual({ first: 16, second: 4, total: 20, draw: 3 });
  expect(personalQualification(settings, "away")?.total).toBeUndefined();
});

it("renders a read-only personal schedule with the live table and official results", () => {
  const games = [match({ tableNumber: 2 }), match({ id: "next" }),
    match({ id: "done", status: "completed", winnerTeamId: "home" }),
    match({ id: "solo", stage: "shotout", status: "completed", awayTeamId: null, homeScore: 13 })];
  const html = renderToStaticMarkup(createElement(MyMatchesPage, {
    rows: buildMyMatchRows(games, "home", new Set(["match-1"])),
    qualification: { first: 16, second: 4, total: 20, draw: 3 }
  }));
  for (const text of ["Tavolo 2", "In corso", "Da giocare", "Concluse", "Vittoria", ">13<", "Numero estratto", ">20<"]) {
    expect(html).toContain(text);
  }
  expect(html).not.toMatch(/<(button|form|input|select|textarea)|Da definire/);
});

it("shows a single score without extra attempts and no qualification panel when absent", () => {
  const render = (qualification: ReturnType<typeof personalQualification>) =>
    renderToStaticMarkup(createElement(MyMatchesPage, { rows: buildMyMatchRows([match()], "home", new Set()), qualification }));
  expect(render({ total: 0 })).toContain("<dd>0</dd>");
  expect(render({ total: 0 })).not.toContain("manche");
  expect(render(null)).not.toContain("Qualificazioni");
});
