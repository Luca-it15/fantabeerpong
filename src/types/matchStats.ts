import type { MatchStage } from "./domain";

export interface PlayerMatchStats {
  participantId: string;
  cupsHit: number;
  cupsDefended: number;
}

export interface TeamMatchStats {
  cupsRemaining: number;
  players: [PlayerMatchStats, PlayerMatchStats];
}

export interface MatchStatsInput {
  stage: MatchStage;
  home: TeamMatchStats;
  away: TeamMatchStats;
  participants: {
    home: [string, string];
    away: [string, string];
  };
}
