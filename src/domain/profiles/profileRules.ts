import type { AuthProviderId, ParticipationType } from "../../types/auth";

type AuthProfileIdentity = {
  uid: string;
  email: string;
  username: string;
  securityRole: "user" | "marker" | "admin";
  role: "player" | "marker" | "admin";
  profileImageUrl: string | null;
  authProviders: AuthProviderId[];
  canChangePassword: boolean;
};

interface ParticipationChangeInput {
  currentType: ParticipationType;
  nextType: ParticipationType;
  activeTeamId: string | null;
  hasPendingTeamRequest: boolean;
}

type ParticipationChangeResult =
  | { allowed: true; reason: null }
  | {
      allowed: false;
      reason: "profile/must-leave-team" | "profile/must-cancel-team-request";
    };

export function canChangeParticipationType(input: ParticipationChangeInput): ParticipationChangeResult {
  if (input.currentType !== "player" || input.nextType !== "viewer") {
    return { allowed: true, reason: null };
  }

  if (input.activeTeamId) {
    return { allowed: false, reason: "profile/must-leave-team" };
  }

  if (input.hasPendingTeamRequest) {
    return { allowed: false, reason: "profile/must-cancel-team-request" };
  }

  return { allowed: true, reason: null };
}

export function deriveAuthCapabilities(providerIds: string[]) {
  const providers = providerIds.filter(
    (providerId): providerId is AuthProviderId =>
      providerId === "password" || providerId === "google.com"
  );

  return {
    providers,
    canChangePassword: providers.includes("password")
  };
}

export function buildExistingAuthProfileUpdates(input: AuthProfileIdentity) {
  return {
    uid: input.uid,
    email: input.email,
    username: input.username,
    usernameNormalized: input.username.trim().toLocaleLowerCase("it"),
    displayName: input.username,
    role: input.role,
    securityRole: input.securityRole,
    profileImageUrl: input.profileImageUrl,
    authProviders: input.authProviders,
    canChangePassword: input.canChangePassword
  };
}

export function buildAuthProfileWrite(input: {
  profileExists: boolean;
  identity: AuthProfileIdentity;
}) {
  const identityUpdates = buildExistingAuthProfileUpdates(input.identity);

  return input.profileExists
    ? identityUpdates
    : {
        ...identityUpdates,
        participationType: null,
        activeTeamId: null,
        linkedLegacyPlayerId: null,
        stats: { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
        onboardingCompleted: false
      };
}

export function buildOnboardingProfileUpdates(input: {
  uid: string;
  email: string;
  username: string;
  participationType: ParticipationType;
}) {
  const username = input.username.trim().replace(/\s+/g, " ");

  if (username.length < 3 || username.length > 32) {
    throw new Error("Il nome utente deve contenere da 3 a 32 caratteri.");
  }

  return {
    username,
    privateProfile: {
      uid: input.uid,
      email: input.email,
      username,
      usernameNormalized: username.toLocaleLowerCase("it"),
      displayName: username,
      participationType: input.participationType,
      onboardingCompleted: true
    },
    publicProfile: {
      uid: input.uid,
      username,
      participationType: input.participationType
    }
  };
}

export function getPostParticipationNavigation(participationType: ParticipationType) {
  return participationType === "player" ? "team" : "tournament";
}

type NavigationStorage = Pick<Storage, "setItem" | "removeItem">;

export async function runWithPostParticipationNavigation<T>(
  storage: NavigationStorage,
  destination: ReturnType<typeof getPostParticipationNavigation>,
  action: () => Promise<T>
) {
  const key = "post-participation-navigation";
  storage.setItem(key, destination);

  try {
    return await action();
  } catch (error) {
    storage.removeItem(key);
    throw error;
  }
}
