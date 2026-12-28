import type { TeamRegistration } from "./teams";
export type TournamentFormat = "knockout" | "groups";
export type MatchMode = "single" | "double";
export type MatchStage = "group" | "shotout" | "knockout";
export type MatchStatus = "scheduled" | "completed" | "bye";
export type UserRole = "player" | "marker" | "admin";
export type CompetitionStage = "setup" | "groups" | "shotout" | "knockout" | "completed";
export type GroupDrawMode = "automatic" | "manual";

export interface MainSettings {
  registrationDeadlines?: Record<string, string>;
  activeCompetitionId: string | null;
}

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string | null;
  profileImageUrl: string | null;
  fullName: string;
  sortName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TeamPlayerSummary {
  id: string;
  fullName: string;
  nickname: string | null;
  profileImageUrl: string | null;
  label: string;
}

export interface TournamentSettings {
  id: string;
  name: string;
  editionNumber?: number;
  sourceCompetitionId?: string | null;
  archivedAt?: string | null;
  format: TournamentFormat;
  formatConfirmed?: boolean;
  matchMode: MatchMode;
  groupsCount: number;
  groupDrawMode: GroupDrawMode;
  groupDrawAssignments: Record<string, string>;
  teamsAdvancing: number;
  championsEliminatedTeams?: number | null;
  competitionStartAt: string | null;
  competitionEndAt: string | null;
  fantasyLockAt: string | null;
  fantasyLockAtTimestamp?: unknown;
  tableCount: number;
  tableColors?: Record<string, string>;
  tournamentStartedAt: string | null;
  activeMatchIdsByTable: Record<string, string>;
  competitionStage: CompetitionStage;
  cupsGroups: number;
  cupsKnockout: number;
  visibleKnockoutRound: number | null;
  teamIds: string[];
  maxFantasyTeams: number;
  captainMultiplier: number;
  winPoints: number;
  finalStageGenerated: boolean;
  leagueDraws?: Record<string, number>;
  leagueRounds31?: 2 | 3 | 4;
  doubleQualification?: boolean;
  doubleShootout?: boolean;
  shootoutAttempts?: Record<string, { first?: number; second?: number }>;
  shootoutTimers?: Record<string, { teamId: string; round: number; end: number }>;
  qualificationScores: Record<string, number>;
  createdAt?: string;
  updatedAt?: string;
}

export interface Team extends TeamRegistration {
  id: string;
  name: string;
  competitionId?: string;
  playerIds: string[];
  playerSummaries: TeamPlayerSummary[];
  groupId: string | null;
  imageUrl?: string | null;
  ownerId?: string;
  memberIds?: string[];
  memberSnapshots?: Array<{
    userId: string | null;
    legacyPlayerId: string | null;
    displayName: string;
    profileImageUrl: string | null;
  }>;
  status?: "recruiting" | "complete" | "archived" | "excluded";
  usedInCompetition?: boolean;
  formerMemberIds?: string[];
  formerMemberSnapshots?: Array<{
    userId: string | null;
    legacyPlayerId: string | null;
    displayName: string;
    profileImageUrl: string | null;
  }>;
  excludedAt?: unknown | null;
  excludedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Match {
  id: string;
  stage: MatchStage;
  stageLabel: string;
  roundOrder: number;
  pairOrder: number;
  leg: number;
  groupId: string | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  status: MatchStatus;
  tableNumber: number | null;
  tableOrder: number | null;
  nextMatchId: string | null;
  nextSlot: "home" | "away" | null;
  homeSeedLabel?: string | null;
  awaySeedLabel?: string | null;
  timerStartedAt?: string | null;
  timerDurationSeconds?: number | null;
  createdAt?: string;
  completedAt?: string | null;
}

export interface FantasyRoster {
  ownerId: string;
  displayName: string;
  teamIds: string[];
  captainTeamId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  username?: string;
  usernameNormalized?: string;
  profileImageUrl?: string | null;
  participationType?: "player" | "viewer" | null;
  securityRole?: "user" | "marker" | "admin";
  authProviders?: Array<"password" | "google.com">;
  canChangePassword?: boolean;
  activeTeamId?: string | null;
  linkedLegacyPlayerId?: string | null;
  stats?: {
    matchesWon: number;
    cupsHit: number;
    cupsDefended: number;
  };
  onboardingCompleted?: boolean;
  createdAt?: string;
}

export interface GroupStanding {
  teamId: string;
  teamName: string;
  groupId: string;
  wins: number;
  losses: number;
  points: number;
  matchesPlayed: number;
  scored: number;
  conceded: number;
  difference: number;
  qualificationScore: number;
  tieBreakLabel: string | null;
  drawRequired?: boolean;
  drawNumber?: number;
}

export interface FantasyRankingRow {
  ownerId: string;
  displayName: string;
  points: number;
  captainTeamId: string | null;
  picks: Array<Team & { fantasyPoints: number; fantasyAdjustments?: Array<{ label: string; points: number }> }>;
}

export interface HallOfFamePlayerSnapshot {
  id: string;
  displayName: string;
  profileImageUrl: string | null;
}

export interface HallOfFameTeamSnapshot {
  id: string;
  name: string;
  imageUrl: string | null;
  players: HallOfFamePlayerSnapshot[];
}

export interface BeerPongPodiumEntry {
  placement: 1 | 2 | 3;
  team: HallOfFameTeamSnapshot;
}

export interface FantasyPodiumEntry {
  placement: 1 | 2 | 3;
  ownerId: string;
  displayName: string;
  points: number;
  captainTeam: HallOfFameTeamSnapshot | null;
  picks: HallOfFameTeamSnapshot[];
}

export interface HallOfFameSnapshot {
  id: string;
  competitionId: string;
  competitionName: string;
  editionNumber: number;
  completedAt: string | null;
  beerPongPodium: BeerPongPodiumEntry[];
  fantasyPodium: FantasyPodiumEntry[];
  createdAt?: string;
}

export interface KnockoutGenerationResult {
  matches: Match[];
}

export interface QualifiedTeamSeed {
  seedLabel: string;
  team: Team;
}

export interface ShotoutGroup {
  groupId: string;
  stageLabel: string;
  teamIds: string[];
}



