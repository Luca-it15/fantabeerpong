import type { Match } from "../../types/domain";

export function resolveSeriesWinner(series: Match[]): string | null {
  if (series.length === 0 || series.some((match) => match.status !== "completed")) {
    return null;
  }

  const wins = new Map<string, number>();
  const scores = new Map<string, number>();
  let secondLegWinner: string | null = null;

  for (const match of series) {
    if (!match.homeTeamId || !match.awayTeamId || !match.winnerTeamId) {
      return null;
    }

    wins.set(match.winnerTeamId, (wins.get(match.winnerTeamId) ?? 0) + 1);
    scores.set(match.homeTeamId, (scores.get(match.homeTeamId) ?? 0) + (match.homeScore ?? 0));
    scores.set(match.awayTeamId, (scores.get(match.awayTeamId) ?? 0) + (match.awayScore ?? 0));

    if (match.leg === 2) {
      secondLegWinner = match.winnerTeamId;
    }
  }

  const [firstTeam, secondTeam] = [...scores.keys()];

  if (!firstTeam || !secondTeam) {
    return null;
  }

  const firstWins = wins.get(firstTeam) ?? 0;
  const secondWins = wins.get(secondTeam) ?? 0;

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? firstTeam : secondTeam;
  }

  const firstScore = scores.get(firstTeam) ?? 0;
  const secondScore = scores.get(secondTeam) ?? 0;

  if (firstScore !== secondScore) {
    return firstScore > secondScore ? firstTeam : secondTeam;
  }

  return secondLegWinner;
}
