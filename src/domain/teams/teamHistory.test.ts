import { describe, expect, it } from "vitest";
import { getDefaultSettings } from "../tournament/groups";
import { historySources, suggestTeams, teamRecord } from "./teamHistory";
import type { Team, TournamentSettings } from "../../types/domain";

const archived = (id: string): TournamentSettings => ({
  ...getDefaultSettings(), id, name: id + "ª edizione", teamIds: [id],
  archivedAt: "2026-01-01", competitionStage: "completed"
});
const team = (id: string): Team => ({
  id, name: "Caffè & Pong", playerIds: [], playerSummaries: [], groupId: null
});

describe("historical team suggestions", () => {
  const sources = historySources(
    [archived("10"), archived("11"), archived("12"), { ...archived("9"), archivedAt: null }],
    ["10", "11", "12", "9"].map(team), "12"
  );
  it("uses the historical roster even without team.competitionId and keeps namesakes separate", () => {
    expect(sources.map(s => s.editionId)).toEqual(["11", "10"]);
  });
  it("finds partial names ignoring case, accents, punctuation and spaces", () => {
    for (const name of ["CAFFE", "caffè pong", "Pong", "caffe-pong 2"]) {
      expect(suggestTeams(sources, name)).toHaveLength(2);
    }
    expect(suggestTeams(sources, "x")).toEqual([]);
    expect(suggestTeams(sources, "altra")).toEqual([]);
  });
  it("ranks exact matches before prefixes and substrings", () => {
    const items = ["Blue Star", "Stars", "Star"].map(name => ({ ...sources[0], team: { ...team(name), name } }));
    expect(suggestTeams(items, "star").map(s => s.team.name)).toEqual(["Star", "Stars", "Blue Star"]);
  });
});

it("counts actual home and away results, excluding byes, shootouts and unplayed games", () => {
  const game = { stage: "group", status: "completed", homeTeamId: "a", awayTeamId: "b",
    homeScore: 2, awayScore: 0, winnerTeamId: "a" } as const;
  expect(teamRecord("a", [
    game, { ...game, homeTeamId: "b", awayTeamId: "a", winnerTeamId: "b" },
    { ...game, winnerTeamId: null, awayScore: 2 }, { ...game, stage: "shotout" },
    { ...game, status: "bye" }, { ...game, status: "scheduled" }, { ...game, homeTeamId: "x" }
  ])).toEqual({ played: 3, wins: 1, losses: 1, draws: 1 });
});
