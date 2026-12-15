import React from "react";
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
  onSaveFantasyTeam: () => undefined,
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

  it("uses native captain radios and a visible selected check", () => {
    const captainMarkup = renderFantasyStep("captain");
    const teamsMarkup = renderFantasyStep("teams");

    expect(captainMarkup).toContain('type="radio"');
    expect(teamsMarkup).toMatch(
      /fantasy-pick-state[^>]*><span aria-hidden="true">✓<\/span>Selezionata/
    );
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

  it("shows a captain fallback when the saved captain is unavailable", () => {
    const ranking: FantasyRankingRow[] = [{
      ownerId: "owner-1",
      displayName: "Mario",
      points: 4,
      captainTeamId: "missing-team",
      picks: teams
    }];
    const markup = renderToStaticMarkup(React.createElement(FantasyRankingPage, {
      fantasyRanking: ranking,
      loading: false
    }));

    expect(markup).toContain("Capitano non disponibile");
  });
});
