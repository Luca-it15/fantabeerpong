import type { GroupStanding } from "../../types/domain";
import type { Attempts } from "./shootout";
import { isQualificationScore } from "./championsLeague";

export function drawQualificationNumber(ids: string[], attempts: Attempts, draws: Record<string, number>,
  teamId: string, random = Math.random) {
  const score = attempts[teamId];
  if (!ids.includes(teamId) || !isQualificationScore(score?.first) || !isQualificationScore(score?.second))
    throw new Error("Salva entrambe le manche prima di estrarre il numero.");
  return drawLeagueNumber(ids.map(id => ({ teamId: id, drawRequired: true })), draws, teamId, random);
}

export function completeDraws(ids: string[], draws: Record<string, number>) {
  const values = ids.map(id => draws[id]);
  return ids.length > 0 && new Set(values).size === ids.length
    && values.every(value => Number.isInteger(value) && value >= 1 && value <= ids.length);
}

export function qualificationTotals(attempts: Attempts) {
  return Object.fromEntries(Object.entries(attempts).map(([id, scores]) =>
    [id, (scores.first ?? 0) + (scores.second ?? 0)]));
}

export function rankLeague(rows: GroupStanding[], scores: Record<string, number>,
  draws: Record<string, number>, complete: boolean, attempts?: Attempts): GroupStanding[] {
  const best = (id: string) => Math.max(attempts?.[id]?.first ?? 0, attempts?.[id]?.second ?? 0);
  const compare = (a: GroupStanding, b: GroupStanding) =>
    b.points - a.points || b.wins - a.wins || (scores[b.teamId] ?? 0) - (scores[a.teamId] ?? 0)
    || best(b.teamId) - best(a.teamId);
  return rows.map(row => {
    const drawRequired = complete && rows.some(other => other !== row && compare(row, other) === 0);
    const drawNumber = attempts || drawRequired ? draws[row.teamId] : undefined;
    return { ...row, qualificationScore: scores[row.teamId] ?? 0, drawRequired, drawNumber,
      tieBreakLabel: drawRequired ? drawNumber ? `Estratto n. ${drawNumber}` : "Estrazione in attesa" : null };
  }).sort((a,b) => compare(a,b) || (a.drawNumber ?? Infinity) - (b.drawNumber ?? Infinity)
    || a.teamName.localeCompare(b.teamName, "it"));
}

export function drawLeagueNumber(rows: Pick<GroupStanding, "teamId" | "drawRequired">[], draws: Record<string, number>, teamId: string, random = Math.random) {
  if (!rows.some(row => row.teamId === teamId && row.drawRequired) || draws[teamId])
    throw new Error("Estrazione non disponibile per questa squadra.");
  const used = new Set(Object.values(draws));
  const remaining = Array.from({ length: rows.length }, (_, i) => i + 1).filter(n => !used.has(n));
  if (!remaining.length) throw new Error("Nessun numero disponibile.");
  return { ...draws, [teamId]: remaining[Math.floor(random() * remaining.length)] };
}
