import { shootoutRanking } from "../domain/tournament/shootout";
import type { FantasyRankingRow, FantasyRoster, Match, Team, TournamentSettings } from "../types/domain";

import { CHAMPIONS_TEAM_COUNTS, PLAYOFF_TEAM_COUNTS, restBonuses, isQualificationScore } from "../domain/tournament/championsLeague";
import { resolveSeriesWinner } from "../domain/tournament/series";

export const FANTASY_ADJUSTMENTS = {
  first: { label: "Primo posto nelle qualificazioni", points: 20 },
  last: { label: "Ultimo posto nelle qualificazioni", points: -20 },
  perfect: { label: "Girone a punteggio pieno", points: 30 },
  qualified: { label: "Accesso al tabellone principale", points: 25 },
  winless: { label: "Eliminazione senza vittorie", points: -10 }
} as const;

export const FANTASY_SCORING_RULES = {
  winPoints: 10,
  shutoutBonus: 70,
  finalistBonus: 50,
  captainFinalMultiplier: 2
} as const;

export function getTeamWins(matches: Match[]): Map<string, number> {
  const wins = new Map<string, number>();

  matches
    .filter((match) => match.stage !== "shotout" && match.status === "completed" && match.winnerTeamId)
    .forEach((match) => {
      const winner = match.winnerTeamId as string;
      wins.set(winner, (wins.get(winner) ?? 0) + 1);
    });

  return wins;
}

function getFinalSeries(matches: Match[]): Match[] {
  const knockoutFinals = matches.filter((match) => match.stage === "knockout" && match.nextMatchId === null);

  if (knockoutFinals.length === 0) {
    return [];
  }

  const finalRoundOrder = Math.max(...knockoutFinals.map((match) => match.roundOrder));

  return knockoutFinals
    .filter((match) => match.roundOrder === finalRoundOrder)
    .sort((left, right) => left.leg - right.leg);
}

function addPoints(scoreMap: Map<string, number>, teamId: string, amount: number) {
  scoreMap.set(teamId, (scoreMap.get(teamId) ?? 0) + amount);
}

function getAdjustments(matches: Match[], settings: TournamentSettings) {
  type Adjustment = typeof FANTASY_ADJUSTMENTS[keyof typeof FANTASY_ADJUSTMENTS];
  const result = new Map<string, Adjustment[]>();
  function award(id: string, adjustment: Adjustment) {
    result.set(id, [...(result.get(id) ?? []), adjustment]);
  }

  const { teamIds, qualificationScores } = settings;
  const scores = teamIds.map(id => qualificationScores?.[id]);
  if (settings.doubleShootout || settings.doubleQualification) {
    const ranking = shootoutRanking(teamIds.map(id => ({ id })), settings.shootoutAttempts ?? {}, settings.leagueDraws);
    if ((settings.doubleQualification ? CHAMPIONS_TEAM_COUNTS : PLAYOFF_TEAM_COUNTS).includes(ranking.length) && ranking.every(row => row.total !== null)) {
      for (const row of ranking) {
        if (row.rank === 1) award(row.team.id, FANTASY_ADJUSTMENTS.first);
        if (row.rank === ranking[ranking.length - 1].rank) award(row.team.id, FANTASY_ADJUSTMENTS.last);
      }
    }
  } else if (scores.length > 1 && scores.every(isQualificationScore)) {
    const best = Math.max(...scores);
    const worst = Math.min(...scores);
    teamIds.forEach((id, index) => {
      if (scores[index] === best) award(id, FANTASY_ADJUSTMENTS.first);
      if (scores[index] === worst) award(id, FANTASY_ADJUSTMENTS.last);
    });
  }

  const groups = matches.filter(match => match.stage === "group");
  const groupWins = getTeamWins(groups);
  const participants = new Set<string>();
  for (const match of groups) {
    if (match.homeTeamId) participants.add(match.homeTeamId);
    if (match.awayTeamId) participants.add(match.awayTeamId);
  }
  const rests = new Set(restBonuses(groups).filter(r => r.credited).map(r => r.teamId));
  for (const id of participants) {
    const scheduled = groups.filter(m => m.homeTeamId === id || m.awayTeamId === id).length;
    if (groupWins.get(id) === scheduled && (scheduled >= 3 || (participants.size === 31 && (groups.length === 31 || rests.has(id))))) award(id, FANTASY_ADJUSTMENTS.perfect);
  }

  const knockout = matches.filter(match => match.stage === "knockout");
  const firstRound = Math.min(...knockout.map(match => match.roundOrder));
  const opening = knockout.filter(match => match.roundOrder === firstRound);
  const qualified = new Set(opening.flatMap(match => [match.homeTeamId, match.awayTeamId]));
  const bracketReady = opening.length > 0 && opening.every(match =>
    match.status === "bye" || (match.homeTeamId && match.awayTeamId)
  );
  if (bracketReady && groups.every(match => match.status === "completed")) {
    for (const id of participants) {
      if (qualified.has(id)) award(id, FANTASY_ADJUSTMENTS.qualified);
      else if (!groupWins.has(id)) award(id, FANTASY_ADJUSTMENTS.winless);
    }
  }

  // A winless qualifier can still win a match until its knockout series is decided.
  const wins = getTeamWins(matches);
  const series = new Map<string, Match[]>();
  for (const match of knockout) {
    const key = `${match.roundOrder}:${match.pairOrder}`;
    series.set(key, [...(series.get(key) ?? []), match]);
  }
  for (const legs of series.values()) {
    const winner = resolveSeriesWinner(legs);
    if (!winner) continue;
    const loser = legs[0].homeTeamId === winner ? legs[0].awayTeamId : legs[0].homeTeamId;
    if (loser && !wins.has(loser)) award(loser, FANTASY_ADJUSTMENTS.winless);
  }
  return result;
}

export function buildFantasyRanking(
  rosters: FantasyRoster[],
  teams: Team[],
  matches: Match[],
  settings: TournamentSettings
): FantasyRankingRow[] {
  const adjustments = getAdjustments(matches, settings);
  const standardPoints = new Map<string, number>();
  const finalStagePoints = new Map<string, number>();
  const finalSeries = getFinalSeries(matches);
  const finalists = new Set<string>();

  finalSeries.forEach((match) => {
    if (match.homeTeamId) {
      finalists.add(match.homeTeamId);
    }

    if (match.awayTeamId) {
      finalists.add(match.awayTeamId);
    }
  });

  matches
    .filter((match) => match.stage !== "shotout" && match.status === "completed" && match.winnerTeamId)
    .forEach((match) => {
      const winnerTeamId = match.winnerTeamId as string;
      const bucket = match.stage === "knockout" ? finalStagePoints : standardPoints;
      const winnerScore = winnerTeamId === match.homeTeamId ? (match.homeScore ?? 0) : (match.awayScore ?? 0);
      const phaseFullCups = match.stage === "group" ? settings.cupsGroups : match.stage === "knockout" ? settings.cupsKnockout : null;

      addPoints(bucket, winnerTeamId, FANTASY_SCORING_RULES.winPoints);

      if (phaseFullCups !== null && winnerScore === phaseFullCups) {
        addPoints(bucket, winnerTeamId, FANTASY_SCORING_RULES.shutoutBonus);
      }
    });

  finalists.forEach((teamId) => {
    addPoints(finalStagePoints, teamId, FANTASY_SCORING_RULES.finalistBonus);
  });

  const teamsById = new Map(teams.map((team) => [team.id, team]));
  return rosters
    .map((roster) => {
      const picks = roster.teamIds
        .map((teamId) => teamsById.get(teamId))
        .filter((team): team is Team => Boolean(team))
        .map(team => {
          const multiplier = team.id === roster.captainTeamId
            ? FANTASY_SCORING_RULES.captainFinalMultiplier
            : 1;
          const fantasyAdjustments = adjustments.get(team.id) ?? [];
          const fantasyPoints = fantasyAdjustments.reduce((sum, item) => sum + item.points, 0)
            + (standardPoints.get(team.id) ?? 0)
            + (finalStagePoints.get(team.id) ?? 0) * multiplier;
          return { ...team, fantasyPoints, fantasyAdjustments };
        });

      const points = picks.reduce((total, pick) => total + pick.fantasyPoints, 0);

      return {
        ownerId: roster.ownerId,
        displayName: roster.displayName,
        points,
        captainTeamId: roster.captainTeamId,
        picks
      };
    })
    .sort((left, right) => {
      if (right.points !== left.points) {
        return right.points - left.points;
      }

      return left.displayName.localeCompare(right.displayName, "it");
    });
}


