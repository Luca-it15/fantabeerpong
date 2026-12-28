import type { Team, TournamentSettings } from "../../types/domain";
import { PLAYOFF_TEAM_COUNTS, generateChampionsKnockoutMatches, isQualificationScore } from "./championsLeague";

export type Attempts = NonNullable<TournamentSettings["shootoutAttempts"]>;

export function shootoutRanking<T extends Pick<Team, 'id'>>(teams: T[], attempts: Attempts, draws: Record<string, number> = {}) {
  const rows = teams.map(team => {
    const { first, second } = attempts[team.id] ?? {};
    const complete = isQualificationScore(first) && isQualificationScore(second);
    return { team, first, second, total: complete ? first + second : null,
      best: complete ? Math.max(first, second) : -1, tied: false, rank: 0 };
  }).sort((a,b) => (b.total ?? -1) - (a.total ?? -1) || b.best - a.best
    || (draws[a.team.id] ?? Infinity) - (draws[b.team.id] ?? Infinity));
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    if (row.total !== null && previous && previous.total === row.total && previous.best === row.best && draws[previous.team.id] === draws[row.team.id]) {
      row.rank = previous.rank;
      previous.tied = row.tied = true;
    } else {
      row.rank = index + 1;
    }
  });
  return rows;
}

export function qualificationSeeds(teams: Team[], attempts: Attempts, draws?: Record<string, number>) {
  const rows = shootoutRanking(teams, attempts, draws);
  if (!rows.length || rows.some(row => row.total === null))
    throw new Error("Completa entrambe le manche per tutte le squadre prima del girone.");
  return Object.fromEntries(rows.map(({team, rank}) => [team.id, rows.length + 1 - rank]));
}

export function shootoutBracket(teams: Team[], attempts: Attempts) {
  const rows = shootoutRanking(teams, attempts);
  if (!PLAYOFF_TEAM_COUNTS.includes(rows.length) || rows.some(row => row.total === null))
    throw new Error("Servono 30, 31 o 32 squadre con entrambe le manche completate.");
  return generateChampionsKnockoutMatches(rows.map(row => ({ teamId: row.team.id })), teams, 24, true);
}
