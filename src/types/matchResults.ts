import type { Match } from "./domain";

export type MatchResultProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "superseded";

export type OfficialResultSource = "player-approved" | "admin" | "marker";

export interface MatchResultProposal {
  id: string;
  competitionId: string;
  matchId: string;
  attemptNumber: number;
  status: MatchResultProposalStatus;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  proposerUserId: string;
  proposerTeamId: string;
  proposerDisplayName: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  resolvedByTeamId: string | null;
  resolvedByDisplayName: string | null;
  rejectionReason: string | null;
  officialResultVersion: number | null;
}

export interface MatchResultSnapshot {
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  completedAt: string | null;
}

export interface MatchResultHistory {
  id: string;
  matchId: string;
  resultVersion: number;
  previousResult: MatchResultSnapshot;
  nextResult: MatchResultSnapshot;
  changedByUserId: string;
  source: OfficialResultSource;
  reason: string | null;
  changedAt: string;
}

export interface MatchNotification {
  id: string;
  type: string;
  competitionId: string;
  matchId: string;
  proposalId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  resolvedAt: string | null;
}

export type MyMatchFilter = "play" | "approve" | "completed";

export type MyMatchRowState =
  | "proposable"
  | "waiting-opponent"
  | "approval-required"
  | "completed";

export interface MatchWithResultState extends Match {
  activeResultProposalId?: string | null;
  resultProposalStatus?: MatchResultProposalStatus | null;
  resultVersion?: number;
  resultSource?: OfficialResultSource | null;
  resultEnteredByUserId?: string | null;
  resultApprovedByUserId?: string | null;
  resultUpdatedAt?: string | null;
}

export interface MyMatchRow {
  match: MatchWithResultState;
  teamId: string;
  opponentTeamId: string;
  opponentTeamName: string;
  filter: MyMatchFilter;
  state: MyMatchRowState;
  activeProposal: MatchResultProposal | null;
  proposalHistory: MatchResultProposal[];
  rejectedHistory: MatchResultProposal[];
  resultHistory: MatchResultHistory[];
  notifications: MatchNotification[];
  canPropose: boolean;
  canApprove: boolean;
  canReject: boolean;
}
