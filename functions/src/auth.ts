import type { CallableRequest } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { appError } from "./errors.js";

export interface AppProfile {
  uid: string;
  username: string;
  email: string;
  participationType: "player" | "viewer" | null;
  securityRole: "user" | "marker" | "admin";
  activeTeamId: string | null;
  linkedLegacyPlayerId: string | null;
  profileImageUrl: string | null;
}

export function requireUid(request: CallableRequest<unknown>) {
  if (!request.auth) {
    throw appError("auth/required", "Devi effettuare l'accesso.", "unauthenticated");
  }
  return request.auth.uid;
}

export async function requireProfile(request: CallableRequest<unknown>) {
  const uid = requireUid(request);
  const snapshot = await getFirestore().doc(`users/${uid}`).get();
  if (!snapshot.exists) {
    throw appError("profile/not-found", "Profilo non trovato.", "not-found");
  }
  const data = snapshot.data()!;
  return {
    uid,
    profile: {
      ...data,
      uid,
      username: data.username ?? data.displayName ?? data.email ?? "Giocatore",
      participationType: data.participationType ?? null,
      securityRole: data.securityRole ?? (data.role === "player" ? "user" : data.role ?? "user"),
      activeTeamId: data.activeTeamId ?? null,
      linkedLegacyPlayerId: data.linkedLegacyPlayerId ?? null,
      profileImageUrl: data.profileImageUrl ?? null
    } as AppProfile
  };
}

export async function requireAdmin(request: CallableRequest<unknown>) {
  const result = await requireProfile(request);
  if (result.profile.securityRole !== "admin") {
    throw appError("auth/admin-required", "Operazione riservata agli amministratori.", "permission-denied");
  }
  return result;
}
