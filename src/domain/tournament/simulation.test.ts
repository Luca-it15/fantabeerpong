import { describe, expect, it } from "vitest";
import { CHAMPIONS_TEAM_COUNTS } from "./championsLeague";
import { getDefaultSettings } from "./groups";
import {
  advanceTournamentSimulation,
  drawSimulationTeam,
  createTournamentPreview,
  getNextSimulationPhase,
  startTournamentSimulation,
  updateSimulationQualificationRule
} from "./simulation";
import { resolveSeriesWinner } from "./series";

function playSteps(
  preview: ReturnType<typeof createTournamentPreview>,
  settings: ReturnType<typeof getDefaultSettings>
) {
  let state = startTournamentSimulation(preview);
  const steps = [];
  for (let index = 0; index < 14; index += 1) {
    const next = advanceTournamentSimulation(preview, settings, state, () => 0.3);
    if (!next) return { steps, simulation: state };
    state = next;
    if (state.doubleQualification && state.qualificationScores && !state.league.length) {
      expect(getNextSimulationPhase(state)).toBeNull();
      expect(state.leagueDraws).toEqual({});
      for (const team of preview.teams) {
        state = drawSimulationTeam(preview, settings, state, team.id, () => 0.3);
      }
    }
    for (const row of next.standings.filter(r => r.drawRequired && !r.drawNumber)) {
      state = drawSimulationTeam(preview, settings, state, row.teamId, () => 0.3);
    }
    steps.push(state);
  }
  throw new Error("Simulation failed to finish within 14 phases.");
}

describe("tournament simulation", () => {
  it.each([2, 3, 4] as const)("supports the 31-team option %i", leagueRounds31 => {
    const settings = { ...getDefaultSettings(), doubleQualification: true, leagueRounds31 };
    const preview = createTournamentPreview(settings, 31);
    const { simulation } = playSteps(preview, settings);
    const games = simulation.league;
    expect(games).toHaveLength(leagueRounds31 === 3 ? 45 : leagueRounds31 * 31 / 2);
    expect(new Set(games.map(m => [m.homeTeamId, m.awayTeamId].sort().join("/"))).size).toBe(games.length);
    const resting = simulation.standings.filter(r => r.matchesPlayed !== leagueRounds31);
    expect(resting).toHaveLength(leagueRounds31 === 3 ? 3 : 0);
    for (const row of simulation.standings) {
      expect(row.points).toBe(3 * (row.wins + (resting.includes(row) ? 1 : 0)));
    }
    expect(simulation.champion).toBeTruthy();
  });

  it.each(CHAMPIONS_TEAM_COUNTS)("plays both qualifications before the league for %i teams", count => {
    const settings = { ...getDefaultSettings(), doubleQualification: true };
    const preview = createTournamentPreview(settings, count);
    expect(startTournamentSimulation(preview).league).toHaveLength(0);
    const { steps, simulation } = playSteps(preview, settings);
    expect(steps.slice(0, 2).map(step => step.lastPhase?.stageLabel)).toEqual([
      "Qualificazioni · Manche 1", "Qualificazioni · Manche 2"
    ]);
    expect(steps[0].league).toHaveLength(0);
    expect(Object.keys(steps[0].leagueDraws ?? {})).toHaveLength(0);
    expect(steps[1].league.every(match => match.status === "scheduled")).toBe(true);
    expect(() => drawSimulationTeam(preview, settings, steps[0], preview.teams[0].id)).toThrow();
    expect(new Set(Object.values(steps[1].leagueDraws ?? {})).size).toBe(count);
    expect(simulation.leagueDraws).toEqual(steps[1].leagueDraws);
    expect(simulation.standings.every(r => r.drawNumber === steps[1].leagueDraws?.[r.teamId])).toBe(true);
    expect(() => drawSimulationTeam(preview, settings, simulation, preview.teams[0].id)).toThrow();
    expect(steps[1].league).toHaveLength(count === 31 ? 62 : count * 3 / 2);
    expect(Object.values(steps[1].qualificationScores ?? {})).toEqual(Array(count).fill(6));
    const blocks = count === 31 ? 5 : 3;
    expect(steps.slice(2, 2 + blocks).map(step => step.lastPhase?.stage)).toEqual(Array(blocks).fill("group"));
    const last = steps[blocks + 1];
    expect(last.standings.every(row => row.matchesPlayed === (count === 31 ? 4 : 3))).toBe(true);
    expect(last.bracket[0].homeTeamId).toBe(last.standings[0].teamId);
    if (count >= 30) {
      expect(preview.qualifiedCount).toBe(24);
      expect(steps[blocks + 2].lastPhase?.stageLabel).toBe("Playoff");
      expect(last.bracket.filter(m => m.status === "bye")).toHaveLength(8);
    }
    expect(simulation.champion).toBeTruthy();
  });

  it.each(CHAMPIONS_TEAM_COUNTS)("pauses for individual draws and advances the lowest number for %i teams", count => {
    const settings = getDefaultSettings();
    const base = createTournamentPreview(settings, count);
    const preview = { ...base, qualificationScores: Object.fromEntries(base.teams.map(team => [team.id, 5])) };
    let state = startTournamentSimulation(preview);
    while (state.league.some(m => m.status === "scheduled"))
      state = advanceTournamentSimulation(preview, settings, state, () => 0.3)!;
    const tied = state.standings.filter(row => row.drawRequired);
    expect(tied.length).toBeGreaterThan(1);
    expect(state.shoutouts).toEqual([]);
    expect(state.bracket).toBe(preview.bracket);
    for (const row of tied) {
      expect(advanceTournamentSimulation(preview, settings, state)).toBeNull();
      state = drawSimulationTeam(preview, settings, state, row.teamId, () => 0.99);
      expect(() => drawSimulationTeam(preview, settings, state, row.teamId)).toThrow();
    }
    const numbers = Object.values(state.leagueDraws!);
    expect(new Set(numbers).size).toBe(tied.length);
    expect(numbers.every(n => n >= 1 && n <= count)).toBe(true);
    const first = state.standings[0];
    const block = state.standings.filter(r => r.points === first.points && r.wins === first.wins);
    if (block.length > 1) expect(first.drawNumber).toBe(Math.min(...block.map(r => r.drawNumber!)));
    expect(state.bracket[0].homeTeamId).toBe(first.teamId);
    expect(getNextSimulationPhase(state)?.stage).toBe("knockout");
    const { simulation } = playSteps(preview, settings);
    expect(simulation.standings.every(r => r.matchesPlayed === (count === 31 ? 4 : 3))).toBe(true);
    expect(simulation.bracket.at(-1)?.winnerTeamId).toBe(simulation.champion?.id);
    expect(preview.league.every(match => match.status === "scheduled")).toBe(true);
  });

  it("seeds the bracket at the end of the league when no shoutout is needed", () => {
    const settings = getDefaultSettings();
    const preview = createTournamentPreview(settings, 20);
    const { steps } = playSteps(preview, settings);
    const afterLeague = steps[2];
    expect(afterLeague.shoutouts).toEqual([]);
    expect(afterLeague.bracket[0].homeTeamId).toBe(afterLeague.standings[0].teamId);
    expect(getNextSimulationPhase(afterLeague)?.stageLabel).toBe("Ottavi di finale");
  });

  it("plays the 24-team final stage for a 32-team league with eight eliminations", () => {
    const settings = { ...getDefaultSettings(), championsEliminatedTeams: 8 };
    const preview = createTournamentPreview(settings, 32);
    const { steps, simulation } = playSteps(preview, settings);
    const firstRound = steps.find(step => step.lastPhase?.stage === "knockout");
    expect(preview.qualifiedCount).toBe(24);
    expect(firstRound?.lastPhase?.stageLabel).toBe("Playoff");
    expect(firstRound?.bracket.filter(match => match.status === "bye")).toHaveLength(8);
    expect(firstRound?.bracket.filter(match => match.status === "completed")).toHaveLength(8);
    expect(simulation.bracket.filter(match => match.status === "completed")).toHaveLength(23);
    expect(simulation.standings.slice(0, 24).some(row => row.teamId === simulation.champion?.id)).toBe(true);
  });

  it("reuses completed league results and rebuilds the bracket when eliminations change during a simulation", () => {
    const settings = { ...getDefaultSettings(), championsEliminatedTeams: 8 };
    const preview = createTournamentPreview(settings, 32);
    const qualificationScores = Object.fromEntries(preview.teams.map((team, index) => [team.id, index]));
    const { steps, simulation } = playSteps({ ...preview, qualificationScores }, settings);
    const updatedSettings = { ...settings, championsEliminatedTeams: 12 };
    const updatedPreview = { ...createTournamentPreview(updatedSettings, 32), qualificationScores };
    const updated = updateSimulationQualificationRule(updatedPreview, updatedSettings, [startTournamentSimulation(preview), ...steps]);
    const afterLeague = updated.at(-1)!;
    const opening = afterLeague.bracket.filter(match => match.roundOrder === 1);
    const next = advanceTournamentSimulation(updatedPreview, updatedSettings, afterLeague, () => 0.3);

    expect(updated).toHaveLength(4);
    expect(afterLeague.league).toEqual(simulation.league);
    expect(afterLeague.champion).toBeNull();
    expect(afterLeague.shoutouts).toHaveLength(0);
    expect(opening.filter(match => match.status === "bye")).toHaveLength(12);
    expect(new Set(opening.flatMap(match => [match.homeTeamId, match.awayTeamId]).filter(Boolean)).size).toBe(20);
    expect(next?.bracket.filter(match => match.status === "completed")).toHaveLength(4);
  });

  it.each(["single", "double"] as const)("plays one %s knockout round at a time with byes and more than ten ties", (matchMode) => {
    const count = 27;
    const settings = { ...getDefaultSettings(), format: "knockout" as const, matchMode };
    const preview = createTournamentPreview(settings, count);
    const { steps, simulation } = playSteps(preview, settings);
    const played = simulation.bracket.filter(match => match.status === "completed");
    const seriesSize = matchMode === "double" ? 2 : 1;
    const final = simulation.bracket.filter(match => match.nextMatchId === null);

    expect(steps).toHaveLength(5);
    expect(steps[0].bracket.filter(match => match.status === "completed")).toHaveLength(11 * seriesSize);
    expect(steps[0].bracket.filter(match => match.roundOrder === 2).every(match =>
      match.homeTeamId && match.awayTeamId && match.status === "scheduled"
    )).toBe(true);
    expect(steps[0].bracket.filter(match => match.roundOrder > 2).every(match => !match.homeTeamId && !match.awayTeamId)).toBe(true);
    expect(steps.slice(0, -1).every(step => step.champion === null)).toBe(true);
    expect(getNextSimulationPhase(simulation)).toBeNull();
    expect(simulation.bracket.filter(match => match.status === "bye")).toHaveLength(5);
    expect(played).toHaveLength((count - 1) * seriesSize);
    expect(played.every(match => match.homeTeamId && match.awayTeamId && match.homeTeamId !== match.awayTeamId)).toBe(true);
    expect(final).toHaveLength(seriesSize);
    expect(resolveSeriesWinner(final)).toBe(simulation.champion?.id);
    for (const match of played.filter(match => match.leg === 2)) {
      const firstLeg = played.find(first => first.id === match.id.replace(/-2$/, "-1"));
      expect([match.homeTeamId, match.awayTeamId]).toEqual([firstLeg?.awayTeamId, firstLeg?.homeTeamId]);
    }
    expect(preview.bracket.every(match => match.homeScore === null)).toBe(true);
  });
});
