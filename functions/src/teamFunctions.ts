import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireProfile } from "./auth.js";
import { appError } from "./errors.js";
import { decideTeamAfterLeave, normalizeTeamName } from "./teamRules.js";

function requireName(value: unknown) {
  if (typeof value !== "string") {
    throw appError("team/invalid-name", "Inserisci un nome squadra.", "invalid-argument");
  }
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 40) {
    throw appError("team/invalid-name", "Il nome squadra deve contenere da 3 a 40 caratteri.", "invalid-argument");
  }
  return name;
}

export const createTeam = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  if (profile.participationType !== "player") {
    throw appError("team/player-required", "Solo un giocatore può creare una squadra.");
  }
  if (profile.activeTeamId) {
    throw appError("team/already-member", "Fai già parte di una squadra.");
  }

  const name = requireName(request.data?.name);
  const nameNormalized = normalizeTeamName(name);
  const imageUrl = typeof request.data?.imageUrl === "string" ? request.data.imageUrl : null;
  const db = getFirestore();
  const teamRef = db.collection("teams").doc();
  const membershipRef = db.collection("teamMemberships").doc();

  await db.runTransaction(async (transaction) => {
    const [freshProfile, duplicate] = await Promise.all([
      transaction.get(db.doc(`users/${uid}`)),
      transaction.get(db.collection("teams").where("nameNormalized", "==", nameNormalized).where("status", "in", ["recruiting", "complete"]).limit(1))
    ]);
    if (freshProfile.data()?.activeTeamId) {
      throw appError("team/already-member", "Fai già parte di una squadra.");
    }
    if (!duplicate.empty) {
      throw appError("team/name-already-used", "Esiste già una squadra attiva con questo nome.", "already-exists");
    }

    const snapshot = {
      userId: uid,
      legacyPlayerId: profile.linkedLegacyPlayerId ?? null,
      displayName: profile.username,
      profileImageUrl: profile.profileImageUrl
    };
    transaction.set(teamRef, {
      id: teamRef.id,
      name,
      nameNormalized,
      imageUrl,
      ownerId: uid,
      memberIds: [uid],
      memberSnapshots: [snapshot],
      status: "recruiting",
      registrationStatus: "pending",
      confirmedBy: null,
      confirmedAt: null,
      usedInCompetition: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      archivedAt: null
    });
    transaction.set(membershipRef, {
      id: membershipRef.id,
      userId: uid,
      teamId: teamRef.id,
      teammateIds: [],
      teammateSnapshots: [],
      teamName: name,
      startedAt: FieldValue.serverTimestamp(),
      endedAt: null,
      endReason: null
    });
    transaction.update(db.doc(`users/${uid}`), {
      activeTeamId: teamRef.id,
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  return { teamId: teamRef.id };
});

export const requestTeamJoin = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  const teamId = request.data?.teamId;
  if (typeof teamId !== "string") {
    throw appError("team/invalid-team", "Squadra non valida.", "invalid-argument");
  }
  if (profile.participationType !== "player") {
    throw appError("team/player-required", "Solo un giocatore può entrare in una squadra.");
  }
  if (profile.activeTeamId) {
    throw appError("team/already-member", "Fai già parte di una squadra.");
  }

  const db = getFirestore();
  const requestRef = db.collection("teamJoinRequests").doc();
  await db.runTransaction(async (transaction) => {
    const [teamSnapshot, freshProfile, pending] = await Promise.all([
      transaction.get(db.doc(`teams/${teamId}`)),
      transaction.get(db.doc(`users/${uid}`)),
      transaction.get(db.collection("teamJoinRequests").where("requesterId", "==", uid).where("status", "==", "pending").limit(1))
    ]);
    if (!teamSnapshot.exists || teamSnapshot.data()?.status !== "recruiting") {
      throw appError("team/not-recruiting", "La squadra non cerca più un giocatore.");
    }
    if (freshProfile.data()?.activeTeamId) {
      throw appError("team/already-member", "Fai già parte di una squadra.");
    }
    if (!pending.empty) {
      throw appError("team/request-already-pending", "Hai già una richiesta pendente.");
    }
    const team = teamSnapshot.data()!;
    transaction.set(requestRef, {
      id: requestRef.id,
      teamId,
      requesterId: uid,
      ownerId: team.ownerId,
      requesterSnapshot: {
        userId: uid,
        legacyPlayerId: profile.linkedLegacyPlayerId ?? null,
        displayName: profile.username,
        profileImageUrl: profile.profileImageUrl
      },
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      resolvedAt: null
    });
  });
  return { requestId: requestRef.id };
});

export const cancelTeamJoinRequest = onCall({ region: "europe-west1" }, async (request) => {
  const { uid } = await requireProfile(request);
  const requestId = request.data?.requestId;
  const ref = getFirestore().doc(`teamJoinRequests/${requestId}`);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.data()?.requesterId !== uid || snapshot.data()?.status !== "pending") {
    throw appError("team/request-not-found", "Richiesta non trovata.", "not-found");
  }
  await ref.update({ status: "cancelled", resolvedAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

export const resolveTeamJoinRequest = onCall({ region: "europe-west1" }, async (request) => {
  const { uid } = await requireProfile(request);
  const requestId = request.data?.requestId;
  const accept = request.data?.accept === true;
  const db = getFirestore();
  const requestRef = db.doc(`teamJoinRequests/${requestId}`);

  await db.runTransaction(async (transaction) => {
    const requestSnapshot = await transaction.get(requestRef);
    if (!requestSnapshot.exists || requestSnapshot.data()?.status !== "pending") {
      throw appError("team/request-not-found", "Richiesta non più disponibile.", "not-found");
    }
    const joinRequest = requestSnapshot.data()!;
    if (joinRequest.ownerId !== uid) {
      throw appError("team/not-owner", "Solo il proprietario può gestire le richieste.", "permission-denied");
    }
    if (!accept) {
      transaction.update(requestRef, { status: "rejected", resolvedAt: FieldValue.serverTimestamp() });
      return;
    }

    const teamRef = db.doc(`teams/${joinRequest.teamId}`);
    const candidateRef = db.doc(`users/${joinRequest.requesterId}`);
    const [teamSnapshot, candidateSnapshot, ownerMemberships] = await Promise.all([
      transaction.get(teamRef),
      transaction.get(candidateRef),
      transaction.get(
        db.collection("teamMemberships")
          .where("userId", "==", uid)
          .where("teamId", "==", joinRequest.teamId)
          .where("endedAt", "==", null)
          .limit(1)
      )
    ]);
    const team = teamSnapshot.data();
    if (!teamSnapshot.exists || team?.status !== "recruiting" || team.memberIds?.length !== 1) {
      throw appError("team/full", "La squadra non ha più posti disponibili.");
    }
    if (candidateSnapshot.data()?.activeTeamId) {
      throw appError("team/candidate-unavailable", "Il giocatore è già entrato in un'altra squadra.");
    }

    const membershipRef = db.collection("teamMemberships").doc();
    transaction.update(teamRef, {
      memberIds: FieldValue.arrayUnion(joinRequest.requesterId),
      memberSnapshots: FieldValue.arrayUnion(joinRequest.requesterSnapshot),
      status: "complete",
      updatedAt: FieldValue.serverTimestamp()
    });
    transaction.update(candidateRef, {
      activeTeamId: joinRequest.teamId,
      updatedAt: FieldValue.serverTimestamp()
    });
    transaction.set(membershipRef, {
      id: membershipRef.id,
      userId: joinRequest.requesterId,
      teamId: joinRequest.teamId,
      teammateIds: [uid],
      teammateSnapshots: team.memberSnapshots?.length > 0 ? [team.memberSnapshots[0]] : [],
      teamName: team.name,
      startedAt: FieldValue.serverTimestamp(),
      endedAt: null,
      endReason: null
    });
    ownerMemberships.docs.forEach((membership) => {
      transaction.update(membership.ref, {
        teammateIds: [joinRequest.requesterId],
        teammateSnapshots: [joinRequest.requesterSnapshot]
      });
    });
    transaction.update(requestRef, { status: "accepted", resolvedAt: FieldValue.serverTimestamp() });
  });

  if (accept) {
    const requestSnapshot = await requestRef.get();
    const joinRequest = requestSnapshot.data()!;
    const pending = await db.collection("teamJoinRequests")
      .where("status", "==", "pending")
      .where("requesterId", "==", joinRequest.requesterId)
      .get();
    const teamPending = await db.collection("teamJoinRequests")
      .where("status", "==", "pending")
      .where("teamId", "==", joinRequest.teamId)
      .get();
    const batch = db.batch();
    [...pending.docs, ...teamPending.docs].forEach((docSnapshot) => {
      batch.update(docSnapshot.ref, { status: "expired", resolvedAt: FieldValue.serverTimestamp() });
    });
    await batch.commit();
  }
  return { ok: true };
});

export const leaveTeam = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  if (!profile.activeTeamId) {
    throw appError("team/not-member", "Non fai parte di una squadra.");
  }
  const db = getFirestore();
  const teamRef = db.doc(`teams/${profile.activeTeamId}`);

  await db.runTransaction(async (transaction) => {
    const teamSnapshot = await transaction.get(teamRef);
    if (!teamSnapshot.exists) {
      transaction.update(db.doc(`users/${uid}`), { activeTeamId: null });
      return;
    }
    const team = teamSnapshot.data()!;
    const decision = decideTeamAfterLeave({
      ownerId: team.ownerId,
      memberIds: team.memberIds,
      leavingUserId: uid,
      usedInCompetition: team.usedInCompetition === true
    });
    transaction.update(db.doc(`users/${uid}`), {
      activeTeamId: null,
      updatedAt: FieldValue.serverTimestamp()
    });

    if (decision.action === "delete") {
      transaction.delete(teamRef);
    } else if (decision.action === "archive") {
      transaction.update(teamRef, {
        memberIds: [],
        memberSnapshots: [],
        status: "archived",
        archivedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    } else {
      transaction.update(teamRef, {
        ownerId: decision.ownerId,
        memberIds: decision.memberIds,
        memberSnapshots: (team.memberSnapshots ?? []).filter((member: { userId: string }) => member.userId !== uid),
        status: "recruiting",
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  });

  const memberships = await db.collection("teamMemberships")
    .where("userId", "==", uid)
    .where("teamId", "==", profile.activeTeamId)
    .where("endedAt", "==", null)
    .get();
  const remainingMemberships = await db.collection("teamMemberships")
    .where("teamId", "==", profile.activeTeamId)
    .where("endedAt", "==", null)
    .get();
  const batch = db.batch();
  memberships.docs.forEach((membership) => batch.update(membership.ref, {
    endedAt: FieldValue.serverTimestamp(),
    endReason: "left"
  }));
  remainingMemberships.docs
    .filter((membership) => membership.data().userId !== uid)
    .forEach((membership) => batch.update(membership.ref, {
      teammateIds: [],
      teammateSnapshots: []
    }));
  await batch.commit();
  return { ok: true };
});

export const deleteOrArchiveTeam = onCall({ region: "europe-west1" }, async (request) => {
  const { uid, profile } = await requireProfile(request);
  const teamId = request.data?.teamId;
  if (teamId !== profile.activeTeamId) {
    throw appError("team/not-member", "Squadra non valida.", "permission-denied");
  }
  const db = getFirestore();
  const teamRef = db.doc(`teams/${teamId}`);
  let memberIds: string[] = [];
  await db.runTransaction(async (transaction) => {
    const team = await transaction.get(teamRef);
    if (!team.exists || team.data()?.ownerId !== uid) {
      throw appError("team/not-owner", "Solo il proprietario può eliminare la squadra.", "permission-denied");
    }
    memberIds = team.data()?.memberIds ?? [];
    memberIds.forEach((memberId) => {
      transaction.update(db.doc(`users/${memberId}`), {
        activeTeamId: null,
        updatedAt: FieldValue.serverTimestamp()
      });
    });
    if (team.data()?.usedInCompetition === true) {
      transaction.update(teamRef, {
        memberIds: [],
        memberSnapshots: [],
        status: "archived",
        archivedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    } else {
      transaction.delete(teamRef);
    }
  });
  const memberships = await db.collection("teamMemberships")
    .where("teamId", "==", teamId)
    .where("endedAt", "==", null)
    .get();
  const batch = db.batch();
  memberships.docs.forEach((membership) => batch.update(membership.ref, {
    endedAt: FieldValue.serverTimestamp(),
    endReason: "team_archived"
  }));
  await batch.commit();
  return { ok: true, affectedMembers: memberIds.length };
});
