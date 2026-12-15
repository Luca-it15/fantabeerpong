import type { PlayerMatchStats } from "../types/matchStats";
import { callAppFunction } from "./callableService";

export function saveMatchStats(input: {
  competitionId: string;
  matchId: string;
  winnerTeamId: string;
  homePlayers: PlayerMatchStats[];
  awayPlayers: PlayerMatchStats[];
}) {
  return callAppFunction<typeof input, { ok: true; version: number }>("saveMatchStats", input);
}
