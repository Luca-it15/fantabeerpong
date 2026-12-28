import { completeDraws, drawQualificationNumber, drawLeagueNumber, qualificationTotals } from "./leagueDraw";
import { qualificationSeeds, shootoutBracket, type Attempts } from "./shootout";
import type { GroupStanding, Match, Team, TournamentSettings } from "../../types/domain";
import {
  computeGroupStandings,
  generateKnockoutMatches,
} from "../../utils/tournament";
import { leagueEliminations, generateChampionsKnockoutMatches, generateChampionsLeagueMatches, getChampionsQualifiedCount } from "./championsLeague";
import { resolveSeriesWinner } from "./series";

type Format = Pick<TournamentSettings, "format" | "matchMode" | "leagueRounds31" | "doubleShootout" | "doubleQualification" | "championsEliminatedTeams">;
export type SimulationSettings = Format & Pick<TournamentSettings, "cupsGroups" | "cupsKnockout">;

function exampleTeams(count: number, ranked = false): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `demo-team-${index + 1}`,
    name: ranked ? `${index + 1}ª classificata` : `Squadra ${String(index + 1).padStart(2, "0")}`,
    groupId: null,
    playerIds: [],
    playerSummaries: []
  }));
}

export function createTournamentPreview(settings: Format, teamCount: number) {
  const teams = exampleTeams(teamCount);
  const qualificationScores = Object.fromEntries(teams.map((team, index) => [
    team.id, Math.round(10 * (1 - index / (teams.length - 1)))
  ]));

  if (settings.doubleShootout) {
    const seeds = exampleTeams(teamCount, true);
    return { doubleShootout: true, teams, qualificationScores, qualifiedCount: 24, league: [],
      bracket: generateChampionsKnockoutMatches(seeds.map(team => ({teamId: team.id})), seeds, 24, true) };
  }
  if (settings.format === "knockout") {
    return {
      teams,
      qualificationScores,
      qualifiedCount: teamCount,
      league: [],
      bracket: generateKnockoutMatches(teams, settings.matchMode).matches
    };
  }

  const qualifiedCount = getChampionsQualifiedCount(teamCount, leagueEliminations(settings, teamCount));
  const seeds = exampleTeams(qualifiedCount, true);
  return {
    teams,
    qualificationScores,
    qualifiedCount,
    doubleQualification: settings.doubleQualification,
    league: generateChampionsLeagueMatches(teams, qualificationScores, settings.leagueRounds31),
    bracket: generateChampionsKnockoutMatches(seeds.map(team => ({ teamId: team.id })), seeds, qualifiedCount, qualifiedCount === 24)
  };
}

function playMatch(match: Match, cups: number, random: () => number): Match {
  if (!match.homeTeamId || !match.awayTeamId) {
    throw new Error("Impossibile simulare una partita senza entrambe le squadre.");
  }
  const homeWins = random() < 0.5;
  const loserScore = Math.floor(random() * cups);
  return {
    ...match,
    homeScore: homeWins ? cups : loserScore,
    awayScore: homeWins ? loserScore : cups,
    winnerTeamId: homeWins ? match.homeTeamId : match.awayTeamId,
    status: "completed"
  };
}

type Preview = ReturnType<typeof createTournamentPreview>;
type SimulationPhase = Pick<Match, "stage" | "roundOrder" | "stageLabel">;

export type TournamentSimulation = {
  leagueDraws?: Record<string, number>;
  attempts?: Attempts;
  qualificationScores?: Record<string, number>;
  doubleQualification?: boolean;
  league: Match[];
  shoutouts: Match[];
  standings: GroupStanding[];
  bracket: Match[];
  champion: Team | null;
  lastPhase: SimulationPhase | null;
};

export function startTournamentSimulation(preview: Preview): TournamentSimulation {
  return {
    ...(preview.doubleShootout ? { attempts: {} } : {}),
    ...(preview.doubleQualification ? { attempts: {}, doubleQualification: true } : {}),
    league: preview.doubleQualification ? [] : preview.league,
    standings: preview.doubleQualification ? [] : computeGroupStandings(preview.teams, preview.league, preview.qualificationScores),
    bracket: preview.bracket,
    shoutouts: [],
    champion: null,
    lastPhase: null
  };
}

export function getNextSimulationPhase(state: TournamentSimulation): SimulationPhase | null {
  if (state.doubleQualification && state.qualificationScores && !state.league.length) return null;
  if (state.standings.some(row => row.drawRequired && !row.drawNumber)) return null;
  if (state.attempts && Object.values(state.attempts)[0]?.second === undefined) {
    const roundOrder = Object.keys(state.attempts).length ? 2 : 1;
    return { stage: "shotout", roundOrder, stageLabel: `${state.doubleQualification ? "Qualificazioni" : "Shootout"} · Manche ${roundOrder}` };
  }
  const next = state.league.find(match => match.status === "scheduled")
    ?? state.shoutouts.find(match => match.status === "scheduled")
    ?? state.bracket.find(match => match.status === "scheduled");
  if (!next) return null;
  const { stage, roundOrder, stageLabel } = next;
  return { stage, roundOrder, stageLabel: stage === "shotout" ? "Shoutout" : stageLabel };
}

function playKnockoutRound(
  bracket: Match[],
  teams: Team[],
  roundOrder: number,
  cups: number,
  random: () => number
) {
  const byId = new Map(bracket.map(match => [
    match.id,
    match.roundOrder === roundOrder && match.status === "scheduled" ? playMatch(match, cups, random) : match
  ]));
  let champion: Team | null = null;
  for (const firstLeg of byId.values()) {
    if (firstLeg.roundOrder !== roundOrder || firstLeg.leg !== 1) continue;
    const returnLeg = byId.get(`ko-${roundOrder}-${firstLeg.pairOrder}-2`);
    const series = returnLeg ? [firstLeg, returnLeg] : [firstLeg];
    const winnerId = firstLeg.status === "bye" ? firstLeg.winnerTeamId : resolveSeriesWinner(series);
    const winner = teams.find(team => team.id === winnerId);
    if (!winner) throw new Error("Impossibile determinare la squadra vincente.");
    const { nextMatchId, nextSlot } = firstLeg;
    if (!nextMatchId || !nextSlot) {
      champion = winner;
      continue;
    }

    const next = byId.get(nextMatchId);
    const nextReturn = byId.get(nextMatchId.replace(/-1$/, "-2"));
    if (next) byId.set(next.id, { ...next, [`${nextSlot}TeamId`]: winner.id, [`${nextSlot}TeamName`]: winner.name });
    if (nextReturn) {
      const opposite = nextSlot === "home" ? "away" : "home";
      byId.set(nextReturn.id, { ...nextReturn, [`${opposite}TeamId`]: winner.id, [`${opposite}TeamName`]: winner.name });
    }
  }
  return { bracket: [...byId.values()], champion };
}

function updateLeagueState(
  preview: Preview,
  settings: SimulationSettings,
  state: TournamentSimulation,
  league: Match[]
): TournamentSimulation {
  const leagueDraws = state.leagueDraws ?? {};
  const scores = state.qualificationScores ?? preview.qualificationScores;
  const standings = computeGroupStandings(preview.teams, league, scores,
    leagueEliminations(settings, preview.teams.length), leagueDraws, state.doubleQualification ? state.attempts : undefined);
  const ready = league.length > 0 && league.every(match => match.status === "completed")
    && !standings.some(row => row.drawRequired && !row.drawNumber);
  const bracket = ready
    ? generateChampionsKnockoutMatches(standings, preview.teams, preview.qualifiedCount, preview.qualifiedCount === 24)
    : preview.bracket;
  return { ...state, league, leagueDraws, standings, bracket };
}

export function drawSimulationTeam(preview: Preview, settings: SimulationSettings,
  state: TournamentSimulation, teamId: string, random = Math.random) {
  if (state.doubleQualification) {
    if (state.league.length || !state.attempts) throw new Error("Estrazioni non disponibili.");
    const ids = preview.teams.map(team => team.id);
    const leagueDraws = drawQualificationNumber(ids, state.attempts, state.leagueDraws ?? {}, teamId, random);
    if (!completeDraws(ids, leagueDraws)) return { ...state, leagueDraws };
    const seeds = qualificationSeeds(preview.teams, state.attempts, leagueDraws);
    const league = generateChampionsLeagueMatches(preview.teams, seeds, settings.leagueRounds31);
    return updateLeagueState(preview, settings, { ...state, leagueDraws }, league);
  }
  const leagueDraws = drawLeagueNumber(state.standings, state.leagueDraws ?? {}, teamId, random);
  return updateLeagueState(preview, settings, { ...state, leagueDraws }, state.league);
}

export function updateSimulationQualificationRule(
  preview: Preview,
  settings: SimulationSettings,
  history: TournamentSimulation[]
): TournamentSimulation[] {
  return history
    .filter(state => !state.lastPhase || state.lastPhase.stage === "group" || (state.doubleQualification && state.lastPhase.stage === "shotout" && !state.league.some(m => m.status === "completed")))
    .map(state => state.doubleQualification && !state.league.length ? { ...state, bracket: preview.bracket } : updateLeagueState(preview, settings, state, state.league));
}

export function advanceTournamentSimulation(
  preview: Preview,
  settings: SimulationSettings,
  state: TournamentSimulation,
  random = Math.random
): TournamentSimulation | null {
  const phase = getNextSimulationPhase(state);
  if (!phase) return null;
  const lastPhase = phase;
  if (state.attempts && phase.stage === "shotout" && !state.qualificationScores) {
    const attempts: Attempts = {};
    for (const team of preview.teams) {
      const score = Math.floor(random() * 11);
      attempts[team.id] = phase.roundOrder === 1 ? { first: score } :
        { ...state.attempts[team.id], second: score };
    }
    if (state.doubleQualification && phase.roundOrder === 2) {
      return { ...state, attempts, lastPhase, qualificationScores: qualificationTotals(attempts), leagueDraws: {} };
    }
    return { ...state, attempts, lastPhase,
      bracket: phase.roundOrder === 2 ? shootoutBracket(preview.teams, attempts) : state.bracket };
  }
  if (phase.stage === "knockout") {
    return {
      ...state,
      ...playKnockoutRound(state.bracket, preview.teams, phase.roundOrder, settings.cupsKnockout, random),
      lastPhase
    };
  }

  const league = phase.stage === "group" ? state.league.map(match => match.roundOrder === phase.roundOrder
    ? playMatch(match, settings.cupsGroups, random)
    : match) : state.league;
  return updateLeagueState(preview, settings, { ...state, lastPhase }, league);
}
