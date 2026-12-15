import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireAdmin, requireProfile } from "./auth.js";
import { appError } from "./errors.js";
import { canApproveLegacyLink } from "./legacyLinkRules.js";
import { rebuildUserStats } from "./matchStatsFunctions.js";

export const requestLegacyPlayerLink = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  const legacyPlayerId = request.data?.legacyPlayerId;
  if (typeof legacyPlayerId !== "string") {
    throw appError("profile/invalid-legacy-player", "Giocatore non valido.", "invalid-argument");
  }
  if (profile.linkedLegacyPlayerId) {
    throw appError("profile/already-linked", "Il profilo è già collegato.");
  }

  const db = getFirestore();
  const duplicate = await db.collection("legacyPlayerLinkRequests")
    .where("requesterUserId", "==", uid)
    .where("status", "==", "pending")
    .limit(1)
    .get();
  if (!duplicate.empty) {
    throw appError("profile/link-request-pending", "Hai già una richiesta in revisione.");
  }
  const legacy = await db.doc(`players/${legacyPlayerId}`).get();
  if (!legacy.exists || legacy.data()?.linkedUserId) {
    throw appError("profile/legacy-already-linked", "Questo giocatore è già collegato o non esiste.");
  }
  const ref = db.collection("legacyPlayerLinkRequests").doc();
  await ref.set({
    id: ref.id,
    requesterUserId: uid,
    requesterUsername: profile.username,
    legacyPlayerId,
    legacyPlayerName: legacy.data()?.fullName ?? legacy.data()?.nickname ?? legacyPlayerId,
    status: "pending",
    reviewedBy: null,
    reviewNote: null,
    createdAt: FieldValue.serverTimestamp(),
    reviewedAt: null
  });
  await legacy.ref.set({ linkStatus: "pending" }, { merge: true });
  return { requestId: ref.id };
});

export const reviewLegacyPlayerLink = onCall({ region: "europe-west1" }, async (request) => {
  const { uid: adminId } = await requireAdmin(request);
  const requestId = request.data?.requestId;
  const approve = request.data?.approve === true;
  const reviewNote = typeof request.data?.reviewNote === "string" ? request.data.reviewNote.trim() : null;
  const db = getFirestore();
  const requestRef = db.doc(`legacyPlayerLinkRequests/${requestId}`);

  await db.runTransaction(async (transaction) => {
    const linkRequest = await transaction.get(requestRef);
    if (!linkRequest.exists || linkRequest.data()?.status !== "pending") {
      throw appError("profile/link-request-not-found", "Richiesta non più disponibile.", "not-found");
    }
    const data = linkRequest.data()!;
    const legacyRef = db.doc(`players/${data.legacyPlayerId}`);
    const userRef = db.doc(`users/${data.requesterUserId}`);
    const [legacy, user] = await Promise.all([
      transaction.get(legacyRef),
      transaction.get(userRef)
    ]);

    if (approve && !canApproveLegacyLink({
      requestStatus: data.status,
      legacyLinkedUserId: legacy.data()?.linkedUserId ?? null,
      userLinkedLegacyPlayerId: user.data()?.linkedLegacyPlayerId ?? null
    })) {
      throw appError("profile/legacy-already-linked", "Il giocatore o l'account è già collegato.");
    }

    transaction.update(requestRef, {
      status: approve ? "approved" : "rejected",
      reviewedBy: adminId,
      reviewNote,
      reviewedAt: FieldValue.serverTimestamp()
    });
    transaction.set(legacyRef, {
      linkedUserId: approve ? data.requesterUserId : null,
      linkStatus: approve ? "linked" : "unlinked",
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    if (approve) {
      transaction.update(userRef, {
        linkedLegacyPlayerId: data.legacyPlayerId,
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  });
  if (approve) {
    const approved = await requestRef.get();
    const data = approved.data()!;
    const events = await db.collection("statEvents")
      .where("participantId", "==", data.legacyPlayerId)
      .get();
    const batch = db.batch();
    events.docs.forEach((event) => batch.update(event.ref, { userId: data.requesterUserId }));
    await batch.commit();
    await rebuildUserStats(data.requesterUserId);
  }
  return { ok: true };
});

export const correctLegacyPlayerLink = onCall({ region: "europe-west1" }, async (request) => {
  await requireAdmin(request);
  const userId = request.data?.userId;
  const legacyPlayerId = request.data?.legacyPlayerId;
  if (typeof userId !== "string") {
    throw appError("profile/invalid-user", "Utente non valido.", "invalid-argument");
  }
  if (legacyPlayerId !== null && typeof legacyPlayerId !== "string") {
    throw appError("profile/invalid-legacy-player", "Giocatore non valido.", "invalid-argument");
  }

  const db = getFirestore();
  let previousLegacyId: string | null = null;
  await db.runTransaction(async (transaction) => {
    const userRef = db.doc(`users/${userId}`);
    const user = await transaction.get(userRef);
    const previousId = user.data()?.linkedLegacyPlayerId;
    previousLegacyId = previousId ?? null;
    if (previousId) {
      transaction.set(db.doc(`players/${previousId}`), {
        linkedUserId: null,
        linkStatus: "unlinked",
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    }
    if (legacyPlayerId) {
      const legacyRef = db.doc(`players/${legacyPlayerId}`);
      const legacy = await transaction.get(legacyRef);
      if (!legacy.exists || (legacy.data()?.linkedUserId && legacy.data()?.linkedUserId !== userId)) {
        throw appError("profile/legacy-already-linked", "Il giocatore è già collegato.");
      }
      transaction.set(legacyRef, {
        linkedUserId: userId,
        linkStatus: "linked",
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    }
    transaction.update(userRef, {
      linkedLegacyPlayerId: legacyPlayerId,
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  const eventBatch = db.batch();
  if (previousLegacyId) {
    const previousEvents = await db.collection("statEvents")
      .where("participantId", "==", previousLegacyId)
      .get();
    previousEvents.docs.forEach((event) => eventBatch.update(event.ref, { userId: null }));
  }
  if (legacyPlayerId) {
    const nextEvents = await db.collection("statEvents")
      .where("participantId", "==", legacyPlayerId)
      .get();
    nextEvents.docs.forEach((event) => eventBatch.update(event.ref, { userId }));
  }
  await eventBatch.commit();
  await rebuildUserStats(userId);
  return { ok: true };
});
