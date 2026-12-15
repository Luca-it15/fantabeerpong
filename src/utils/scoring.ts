import type { FantasyRankingRow, FantasyRoster, Match, Team, TournamentSettings } from "../types/domain";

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

function getKnockoutSeriesWinner(series: Match[]): string | null {
  if (series.length === 0 || series.some((match) => match.status !== "completed")) {
    return null;
  }

  const winCounter = new Map<string, number>();
  const scoreCounter = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) {
      return null;
    }

    winCounter.set(match.winnerTeamId, (winCounter.get(match.winnerTeamId) ?? 0) + 1);
    scoreCounter.set(match.homeTeamId, (scoreCounter.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scoreCounter.set(match.awayTeamId, (scoreCounter.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));

    if (match.leg === 2) {
      secondLegWinner = match.winnerTeamId;
    }
  }

  const [firstTeam, secondTeam] = [...scoreCounter.keys()];

  if (!firstTeam || !secondTeam) {
    return null;
  }

  const firstWins = winCounter.get(firstTeam) ?? 0;
  const secondWins = winCounter.get(secondTeam) ?? 0;

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? firstTeam : secondTeam;
  }

  const firstScore = scoreCounter.get(firstTeam) ?? 0;
  const secondScore = scoreCounter.get(secondTeam) ?? 0;

  if (firstScore !== secondScore) {
    return firstScore > secondScore ? firstTeam : secondTeam;
  }

  return secondLegWinner;
}

function addPoints(scoreMap: Map<string, number>, teamId: string, amount: number) {
  scoreMap.set(teamId, (scoreMap.get(teamId) ?? 0) + amount);
}

export function buildFantasyRanking(
  rosters: FantasyRoster[],
  teams: Team[],
  matches: Match[],
  settings: TournamentSettings
): FantasyRankingRow[] {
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

  return rosters
    .map((roster) => {
      const picks = roster.teamIds
        .map((teamId) => teams.find((team) => team.id === teamId))
        .filter((team): team is Team => Boolean(team));

      const points = picks.reduce((total, team) => {
        const teamStandardPoints = standardPoints.get(team.id) ?? 0;
        const teamFinalStagePoints = finalStagePoints.get(team.id) ?? 0;
        const teamPoints = team.id === roster.captainTeamId
          ? teamStandardPoints + teamFinalStagePoints * FANTASY_SCORING_RULES.captainFinalMultiplier
          : teamStandardPoints + teamFinalStagePoints;

        return total + teamPoints;
      }, 0);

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


