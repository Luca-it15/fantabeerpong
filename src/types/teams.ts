export type TeamStatus = "recruiting" | "complete" | "archived" | "excluded";
export type TeamJoinRequestStatus = "pending" | "accepted" | "rejected" | "cancelled" | "expired";

export interface TeamMemberSnapshot {
  userId: string | null;
  legacyPlayerId: string | null;
  displayName: string;
  profileImageUrl: string | null;
}

export interface TeamRegistration {
  motto?: string;
  registrationStatus?: "pending" | "confirmed";
  confirmedBy?: string | null;
  confirmedAt?: unknown;
}

export interface PlayerTeam extends TeamRegistration {
  id: string;
  competitionId: string;
  name: string;
  nameNormalized: string;
  imageUrl: string | null;
  ownerId: string;
  memberIds: string[];
  memberSnapshots: TeamMemberSnapshot[];
  status: TeamStatus;
  usedInCompetition: boolean;
  formerMemberIds?: string[];
  formerMemberSnapshots?: TeamMemberSnapshot[];
  createdAt?: unknown;
  updatedAt?: unknown;
  archivedAt?: unknown | null;
  excludedAt?: unknown | null;
  excludedBy?: string | null;
}

export interface TeamJoinRequest {
  id: string;
  competitionId: string;
  teamId: string;
  requesterId: string;
  ownerId: string;
  requesterSnapshot?: TeamMemberSnapshot;
  status: TeamJoinRequestStatus;
  createdAt?: unknown;
  resolvedAt?: unknown | null;
}

export interface TeamMembership {
  id: string;
  competitionId: string;
  userId: string;
  teamId: string;
  teammateIds: string[];
  teammateSnapshots?: TeamMemberSnapshot[];
  teamName?: string;
  startedAt?: unknown;
  endedAt?: unknown | null;
  endReason?: "left" | "team_archived" | "team_excluded" | "admin_correction" | null;
}
