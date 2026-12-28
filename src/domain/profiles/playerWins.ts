import type { Match } from "../../types/domain";
import type { TeamMembership } from "../../types/teams";

export type WinningMatch = Pick<Match, "id" | "stage" | "status" | "winnerTeamId" | "homeTeamId" | "awayTeamId"> & {
  completedAt?: unknown;
  playerStats?: Partial<Record<"home" | "away", { participantId: string }[]>>;
};

function millis(value: unknown): number | undefined {
  if (typeof value === "string") {
    const time = Date.parse(value);
    return Number.isFinite(time) ? time : undefined;
  }
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
    return value.toMillis();
  }
}

export function countPlayerWins(
  matches: WinningMatch[], teamId: string, uid: string, legacyId?: string | null,
  membership?: Pick<TeamMembership, "startedAt" | "endedAt">
) {
  const wins = new Set<string>();
  const start = millis(membership?.startedAt);
  const end = millis(membership?.endedAt);
  for (const match of matches) {
    if (match.stage === "shotout" || match.status !== "completed" || match.winnerTeamId !== teamId
      || !match.homeTeamId || !match.awayTeamId) continue;
    const side = match.homeTeamId === teamId ? "home" : match.awayTeamId === teamId ? "away" : null;
    if (!side) continue;
    const lineup = match.playerStats?.[side];
    if (lineup?.length) {
      // A recorded lineup takes precedence over the roster, e.g. after a substitution.
      if (!lineup.some(p => p.participantId === uid || (legacyId && p.participantId === legacyId))) continue;
    } else {
      const time = millis(match.completedAt);
      if (time !== undefined && ((start !== undefined && time < start) || (end !== undefined && time > end))) continue;
      if (time === undefined && membership?.endedAt) continue;
    }
    wins.add(match.id);
  }
  return wins.size;
}
