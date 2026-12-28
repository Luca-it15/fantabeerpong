import React from "react";
import { buildFantasyRanking } from "../../utils/scoring";
import type { Match } from "../../types/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  FantasyRankingRow,
  Team,
  TournamentSettings
} from "../../types/domain";
import { FantasyRankingPage } from "./FantasyRankingPage";
import { FantasyTabContent } from "./FantasyTabContent";

const competition: TournamentSettings = {
  id: "competition-1",
  name: "Test",
  format: "groups",
  matchMode: "single",
  groupsCount: 1,
  groupDrawMode: "automatic",
  groupDrawAssignments: {},
  teamsAdvancing: 2,
  competitionStartAt: null,
  competitionEndAt: null,
  fantasyLockAt: null,
  competitionStage: "setup",
  cupsGroups: 10,
  cupsKnockout: 10,
  visibleKnockoutRound: null,
  teamIds: ["team-1", "team-2"],
  maxFantasyTeams: 2,
  captainMultiplier: 2,
  winPoints: 3,
  finalStageGenerated: false,
  tableCount: 1,
  tournamentStartedAt: null,
  activeMatchIdsByTable: {}
  ,
  qualificationScores: {}
};

const teams: Team[] = [
  {
    id: "team-1",
    name: "Luppoli",
    playerIds: [],
    playerSummaries: [],
    groupId: null
  },
  {
    id: "team-2",
    name: "Malti",
    playerIds: [],
    playerSummaries: [],
    groupId: null
  }
];

const baseFantasyProps = {
  competition,
  competitionTeams: teams,
  lockClosed: false,
  selectedTeamIds: ["team-1", "team-2"],
  selectedFantasyTeams: teams,
  captainTeamId: "team-1",
  hasUnsavedChanges: true,
  hasSavedRoster: true,
  busyAction: null,
  isMutating: false,
  canDeleteFantasyTeam: true,
  onStepChange: () => undefined,
  onToggleFantasyPick: () => undefined,
  onCaptainChange: () => undefined,
  onSaveFantasyTeam: async () => true,
  onDeleteFantasyTeam: () => undefined,
  teamRosterText: (team: Team) => `${team.name} roster`
};

function renderFantasyStep(currentStep: "teams" | "captain" | "confirm") {
  return renderToStaticMarkup(React.createElement(FantasyTabContent, {
    ...baseFantasyProps,
    currentStep
  }));
}

function renderFantasyStepWithProps(
  currentStep: "teams" | "captain" | "confirm",
  props: Partial<React.ComponentProps<typeof FantasyTabContent>>
) {
  return renderToStaticMarkup(React.createElement(FantasyTabContent, {
    ...baseFantasyProps,
    ...props,
    currentStep
  }));
}

describe("FantasyTabContent static markup", () => {
  it.each([
    ["teams", "Fase 1 di 3"],
    ["captain", "Fase 2 di 3"],
    ["confirm", "Fase 3 di 3"]
  ] as const)("shows persistent dirty status and full heading in %s", (step, heading) => {
    const markup = renderFantasyStep(step);

    expect(markup).toContain("Modifiche non salvate. Salva per renderle definitive.");
    expect(markup).toContain(heading);
  });

  it("prompts an empty unsaved roster to complete the wizard", () => {
    const markup = renderFantasyStepWithProps("teams", {
      selectedTeamIds: [],
      selectedFantasyTeams: [],
      captainTeamId: null,
      hasUnsavedChanges: false,
      hasSavedRoster: false
    });

    expect(markup).toContain("Completa le fasi per salvare la squadra");
  });

  it("shows a confirmed solo registration alongside pairs and explains the pending teammate", () => {
    const markup = renderFantasyStepWithProps("teams", {
      competitionTeams: [...teams, { ...teams[0], id: "solo", name: "Malto", status: "recruiting", registrationStatus: "confirmed" }]
    });
    expect(markup).toContain("Malto");
    expect(markup).toContain("In attesa del secondo giocatore");
    expect(markup).toContain('type="search"');
    expect(markup.match(/class="draft-row"/g)).toHaveLength(3);
  });

  it("uses native captain radios and a visible selected check", () => {
    const captainMarkup = renderFantasyStep("captain");
    const teamsMarkup = renderFantasyStep("teams");

    expect(captainMarkup).toContain('type="radio"');
    expect(teamsMarkup).toMatch(
      /fantasy-pick-state[^>]*><span aria-hidden="true">✓<\/span>Selezionata/
    );
  });

  it("opens a saved roster with its captain and no wizard", () => {
    const html = renderFantasyStepWithProps("teams", { hasUnsavedChanges: false });
    expect(html).toContain("La mia squadra Fanta");
    expect(html).toContain("★ Capitano");
    expect(html).toContain("Modifica squadra");
    expect(html).not.toContain("draft-steps");
    for (const team of teams) expect(html).toContain(team.name);
    expect(renderFantasyStepWithProps("teams", { hasUnsavedChanges: false, lockClosed: true }))
      .not.toContain("Modifica squadra");
  });

  it("waits for confirmation even if the local snapshot has already changed", () => {
    const html = renderFantasyStepWithProps("confirm", {
      hasUnsavedChanges: false, busyAction: "save-fantasy", isMutating: true
    });
    expect(html).toContain("Salvataggio in corso");
    expect(html).not.toContain("Formazione salvata");
  });

  it("labels the delete action as leaving the fantasy competition", () => {
    expect(renderFantasyStep("confirm")).toContain("Cancellati dal Fanta");
  });
});

describe("FantasyRankingPage static markup", () => {
  it("distinguishes loading from an empty ranking", () => {
    const loadingMarkup = renderToStaticMarkup(React.createElement(FantasyRankingPage, {
      fantasyRanking: [],
      loading: true
    }));
    const emptyMarkup = renderToStaticMarkup(React.createElement(FantasyRankingPage, {
      fantasyRanking: [],
      loading: false
    }));

    expect(loadingMarkup).toContain("Caricamento classifica Fanta…");
    expect(loadingMarkup).not.toContain("Nessuna squadra fanta registrata.");
    expect(emptyMarkup).toContain("Nessuna squadra fanta registrata.");
  });

  it("marks the current position and exposes each lineup in a disclosure", () => {
    const rows = ["Ada", "Luca"].map((displayName, index) => ({
      ownerId: displayName, displayName, points: 100 - index, captainTeamId: teams[0].id, picks: teams.map((team, i) => ({ ...team, fantasyPoints: i ? 0 : 100 - index }))
    }));
    const markup = renderToStaticMarkup(React.createElement(FantasyRankingPage, {
      fantasyRanking: rows, loading: false, userId: "Luca"
    }));

    expect(markup).toContain("Vai alla mia posizione");
    expect(markup).toContain('value="2" class="is-mine"');
    expect(markup.match(/<summary/g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Scelte di Luca"');
    expect(markup).toContain("Malti");
    expect(markup).toContain('class="standings-pick-score">99 pt');
    expect(markup).toContain('class="standings-pick-score">0 pt');
  });

  it("adds each pick once and doubles only final-stage points for the captain", () => {
    const group: Match = {
      id: "group", stage: "group", stageLabel: "Girone", roundOrder: 1, pairOrder: 1, leg: 1,
      groupId: "A", homeTeamId: teams[0].id, awayTeamId: teams[1].id,
      homeTeamName: teams[0].name, awayTeamName: teams[1].name,
      homeScore: 10, awayScore: 0, winnerTeamId: teams[0].id, status: "completed",
      tableNumber: null, tableOrder: null, nextMatchId: null, nextSlot: null
    };
    const ranking = buildFantasyRanking(teams.map(team => ({
      ownerId: team.id, displayName: team.name, teamIds: competition.teamIds, captainTeamId: team.id
    })), teams, [group, { ...group, id: "final", stage: "knockout", homeScore: 3 }], competition);
    expect(ranking.map(row => row.picks.map(pick => pick.fantasyPoints)))
      .toEqual([[225, 65], [165, 115]]);
    expect(ranking.map(row => row.points)).toEqual([290, 280]);
  });

  it("counts tied qualification extremes only after every participant has a score", () => {
    const pool = ["a", "b", "c", "d"].map(id => ({ ...teams[0], id }));
    const teamIds = pool.map(team => team.id);
    const points = (qualificationScores: Record<string, number>) => buildFantasyRanking([
      { ownerId: "owner", displayName: "Test", teamIds, captainTeamId: "a" }
    ], pool, [], { ...competition, teamIds, qualificationScores })[0].picks.map(p => p.fantasyPoints);
    expect(points({ a: 9, b: 9, c: 0 })).toEqual([0, 0, 0, 0]);
    expect(points({ a: 9, b: 9, c: 0, d: 0, excluded: 10 })).toEqual([20, 20, -20, -20]);
    expect(points({ a: 5, b: 5, c: 5, d: 5 })).toEqual([0, 0, 0, 0]);
  });

  it("combines a perfect group with bracket access and waits for elimination", () => {
    const [a, b] = competition.teamIds;
    const groups: Match[] = [1, 2, 3].map(roundOrder => ({
      id: String(roundOrder), stage: "group", stageLabel: "Girone", roundOrder, pairOrder: 1, leg: 1,
      groupId: "A", homeTeamId: a, awayTeamId: b, homeTeamName: "A", awayTeamName: "B",
      homeScore: null, awayScore: null, winnerTeamId: a, status: "completed",
      tableNumber: null, tableOrder: null, nextMatchId: null, nextSlot: null
    }));
    const shot: Match = { ...groups[0], id: "shot", stage: "shotout", winnerTeamId: b };
    const opening: Match = { ...groups[0], id: "ko", stage: "knockout", nextMatchId: "final",
      awayTeamId: "c", status: "scheduled", winnerTeamId: null };
    const points = (matches: Match[]) => buildFantasyRanking([
      { ownerId: "owner", displayName: "Test", teamIds: [a, b], captainTeamId: a }
    ], teams, matches, competition)[0].picks.map(p => p.fantasyPoints);
    expect(points(groups.slice(0, 2))).toEqual([20, 0]);
    expect(points([...groups, shot])).toEqual([60, 0]);
    expect(points([...groups, shot, opening])).toEqual([85, -10]);
    expect(points([...groups, shot, { ...opening, awayTeamId: b }])).toEqual([85, 25]);
  });

  it("shows a captain fallback when the saved captain is unavailable", () => {
    const ranking: FantasyRankingRow[] = [{
      ownerId: "owner-1",
      displayName: "Mario",
      points: 4,
      captainTeamId: "missing-team",
      picks: teams.map(team => ({ ...team, fantasyPoints: 2 }))
    }];
    const markup = renderToStaticMarkup(React.createElement(FantasyRankingPage, {
      fantasyRanking: ranking,
      loading: false
    }));

    expect(markup).toContain("Capitano non disponibile");
  });
});
