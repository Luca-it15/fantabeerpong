import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireProfile, requireUid } from "./auth.js";
import { appError } from "./errors.js";

function normalizeUsername(value: unknown) {
  if (typeof value !== "string") {
    throw appError("profile/invalid-username", "Inserisci un nome utente valido.", "invalid-argument");
  }
  const username = value.trim().replace(/\s+/g, " ");
  if (username.length < 3 || username.length > 32) {
    throw appError("profile/invalid-username", "Il nome utente deve contenere da 3 a 32 caratteri.", "invalid-argument");
  }
  return username;
}

export const completeUserOnboarding = onCall({ region: "europe-west1" }, async (request) => {
  const uid = requireUid(request);
  const username = normalizeUsername(request.data?.username);
  const participationType = request.data?.participationType;
  if (participationType !== "player" && participationType !== "viewer") {
    throw appError("profile/invalid-participation-type", "Seleziona Giocatore o Visitatore.", "invalid-argument");
  }

  const authUser = await getAuth().getUser(uid);
  const providerIds = authUser.providerData.map((provider) => provider.providerId);
  const payload = {
    uid,
    username,
    usernameNormalized: username.toLocaleLowerCase("it"),
    displayName: username,
    email: authUser.email ?? "",
    participationType,
    authProviders: providerIds,
    canChangePassword: providerIds.includes("password"),
    onboardingCompleted: true,
    activeTeamId: null,
    stats: { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
    updatedAt: FieldValue.serverTimestamp()
  };

  const db = getFirestore();
  await Promise.all([
    db.doc(`users/${uid}`).set(payload, { merge: true }),
    db.doc(`publicProfiles/${uid}`).set({
      uid,
      username,
      profileImageUrl: null,
      participationType,
      stats: payload.stats,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true }),
    getAuth().updateUser(uid, { displayName: username })
  ]);

  return { ok: true };
});

export const updateParticipationType = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  const nextType = request.data?.participationType;
  if (nextType !== "player" && nextType !== "viewer") {
    throw appError("profile/invalid-participation-type", "Tipo utente non valido.", "invalid-argument");
  }

  if (nextType === "viewer") {
    if (profile.activeTeamId) {
      throw appError("profile/must-leave-team", "Esci prima dalla squadra attiva.");
    }
    const pending = await getFirestore()
      .collection("teamJoinRequests")
      .where("requesterId", "==", uid)
      .where("status", "==", "pending")
      .limit(1)
      .get();
    if (!pending.empty) {
      throw appError("profile/must-cancel-team-request", "Annulla prima la richiesta di ingresso pendente.");
    }
  }

  const db = getFirestore();
  await Promise.all([
    db.doc(`users/${uid}`).update({
      participationType: nextType,
      updatedAt: FieldValue.serverTimestamp()
    }),
    db.doc(`publicProfiles/${uid}`).set({
      participationType: nextType,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true })
  ]);
  return { ok: true };
});

export const updateUserSettings = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  const username = request.data?.username === undefined
    ? profile.username
    : normalizeUsername(request.data.username);
  const profileImageUrl = request.data?.profileImageUrl === undefined
    ? null
    : request.data.profileImageUrl;
  if (profileImageUrl !== null && typeof profileImageUrl !== "string") {
    throw appError("profile/invalid-image", "Immagine profilo non valida.", "invalid-argument");
  }

  const db = getFirestore();
  await Promise.all([
    db.doc(`users/${uid}`).update({
      username,
      usernameNormalized: username.toLocaleLowerCase("it"),
      displayName: username,
      ...(request.data?.profileImageUrl !== undefined ? { profileImageUrl } : {}),
      updatedAt: FieldValue.serverTimestamp()
    }),
    db.doc(`publicProfiles/${uid}`).set({
      username,
      ...(request.data?.profileImageUrl !== undefined ? { profileImageUrl } : {}),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true }),
    getAuth().updateUser(uid, {
      displayName: username,
      ...(request.data?.profileImageUrl !== undefined ? { photoURL: profileImageUrl } : {})
    })
  ]);
  return { ok: true };
});
