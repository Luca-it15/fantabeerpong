export type ParticipationType = "player" | "viewer";
export type SecurityRole = "user" | "marker" | "admin";
export type AuthProviderId = "password" | "google.com";

export interface UserStats {
  matchesWon: number;
  cupsHit: number;
  cupsDefended: number;
}

export interface UserProfile {
  uid: string;
  username: string;
  usernameNormalized: string;
  email: string;
  profileImageUrl: string | null;
  participationType: ParticipationType | null;
  securityRole: SecurityRole;
  authProviders: AuthProviderId[];
  canChangePassword: boolean;
  activeTeamId: string | null;
  linkedLegacyPlayerId: string | null;
  stats: UserStats;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicUserProfile {
  uid: string;
  username: string;
  profileImageUrl: string | null;
  participationType: ParticipationType;
  stats: UserStats;
}
