import type { Match } from "../../types/domain";

export type TableAnnouncement = {
  id: string;
  tableNumber: number;
  homeTeamName: string;
  awayTeamName: string;
};

export function resolveTableAnnouncements(
  active: Record<string, string>,
  previous: Record<string, string>,
  matches: readonly Match[]
): {
  ready: boolean;
  announcements: TableAnnouncement[];
} {
  const matchesById = new Map(matches.map((match) => [match.id, match]));
  const activeEntries = Object.entries(active);
  const ready = activeEntries.every(([, matchId]) => matchesById.has(matchId));

  if (!ready) {
    return { ready: false, announcements: [] };
  }

  const previousMatchIds = new Set(Object.values(previous));
  const announcements = activeEntries.flatMap(([tableKey, matchId]) => {
    if (previousMatchIds.has(matchId)) return [];
    const match = matchesById.get(matchId);
    if (!match) return [];

    return [{
      id: `${tableKey}-${matchId}`,
      tableNumber: Number(tableKey),
      homeTeamName: match.homeTeamName,
      awayTeamName: match.awayTeamName
    }];
  });

  return { ready: true, announcements };
}
