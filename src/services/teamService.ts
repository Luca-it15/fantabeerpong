import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import {
  buildTeamExclusionPlan,
  buildTeamNameReservationKey,
  canExcludeTeam,
  getTeamAfterMemberLeaves,
  normalizeTeamName
} from "../domain/teams/teamRules";
import type { AppUser, TournamentSettings } from "../types/domain";
import type { PlayerTeam, TeamJoinRequest, TeamMembership, TeamMemberSnapshot } from "../types/teams";

function mapTeam(id: string, raw: Omit<PlayerTeam, "id">): PlayerTeam {
  return { ...raw, id };
}

function requireUserId() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Devi effettuare l'accesso.");
  return uid;
}

function normalizeName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 40) {
    throw new Error("Il nome squadra deve contenere da 3 a 40 caratteri.");
  }
  return name;
}

function memberSnapshot(uid: string, profile: AppUser): TeamMemberSnapshot {
  return {
    userId: uid,
    legacyPlayerId: profile.linkedLegacyPlayerId ?? null,
    displayName: profile.username ?? profile.displayName,
    profileImageUrl: profile.profileImageUrl ?? null
  };
}

function requestId(competitionId: string, userId: string) {
  return `${competitionId}_${userId}`;
}

function membershipId(competitionId: string, teamId: string, userId: string) {
  return `${competitionId}_${teamId}_${userId}`;
}

function reservationRef(competitionId: string, name: string) {
  return doc(db, "competitions", competitionId, "teamNames", buildTeamNameReservationKey(name));
}

export function subscribeRecruitingTeams(competitionId: string | null, onValue: (teams: PlayerTeam[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }
  return onSnapshot(
    query(
      collection(db, "teams"),
      where("competitionId", "==", competitionId),
      where("status", "==", "recruiting"),
      orderBy("name")
    ),
    (snapshot) => onValue(snapshot.docs.map((item) => mapTeam(item.id, item.data() as Omit<PlayerTeam, "id">)))
  );
}

export function subscribeCompleteTeams(competitionId: string | null, onValue: (teams: PlayerTeam[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }
  return onSnapshot(
    query(
      collection(db, "teams"),
      where("competitionId", "==", competitionId),
      where("status", "==", "complete"),
      orderBy("name")
    ),
    (snapshot) => onValue(snapshot.docs.map((item) => mapTeam(item.id, item.data() as Omit<PlayerTeam, "id">)))
  );
}

export function subscribeTeam(teamId: string | null, onValue: (team: PlayerTeam | null) => void) {
  if (!teamId) {
    onValue(null);
    return () => undefined;
  }
  return onSnapshot(doc(db, "teams", teamId), (snapshot) => {
    onValue(snapshot.exists() ? mapTeam(snapshot.id, snapshot.data() as Omit<PlayerTeam, "id">) : null);
  });
}

export function subscribeOwnedRequests(ownerId: string, competitionId: string | null, onValue: (requests: TeamJoinRequest[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }
  return onSnapshot(
    query(
      collection(db, "teamJoinRequests"),
      where("competitionId", "==", competitionId),
      where("ownerId", "==", ownerId),
      where("status", "==", "pending"),
      orderBy("createdAt", "desc")
    ),
    (snapshot) => onValue(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as TeamJoinRequest)))
  );
}

export function subscribeMyPendingRequests(userId: string, competitionId: string | null, onValue: (requests: TeamJoinRequest[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }
  return onSnapshot(
    query(
      collection(db, "teamJoinRequests"),
      where("competitionId", "==", competitionId),
      where("requesterId", "==", userId),
      where("status", "==", "pending")
    ),
    (snapshot) => onValue(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as TeamJoinRequest)))
  );
}

export function subscribeMembershipHistory(userId: string, onValue: (items: TeamMembership[]) => void) {
  return onSnapshot(
    query(collection(db, "teamMemberships"), where("userId", "==", userId), orderBy("startedAt", "desc")),
    (snapshot) => onValue(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as TeamMembership)))
  );
}

export const teamCommands = {
  async setConfirmation(competitionId: string, teamId: string, confirmed: boolean) {
    const uid = requireUserId();
    const ref = doc(db, "teams", teamId);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const team = snapshot.data() as PlayerTeam | undefined;
      if (!team || team.competitionId !== competitionId ||
          (team.status !== "recruiting" && team.status !== "complete")) {
        throw new Error("Squadra non disponibile per questa edizione.");
      }
      if ((team.registrationStatus === "confirmed") === confirmed) return;
      transaction.update(ref, {
        registrationStatus: confirmed ? "confirmed" : "pending",
        confirmedBy: confirmed ? uid : null,
        confirmedAt: confirmed ? serverTimestamp() : null,
        updatedAt: serverTimestamp()
      });
    });
  },

  async create(competitionId: string, nameInput: string, imageUrl: string | null) {
    const uid = requireUserId();
    const name = normalizeName(nameInput);
    const nameNormalized = normalizeTeamName(name);
    const teamRef = doc(collection(db, "teams"));
    const userRef = doc(db, "users", uid);
    const pendingRef = doc(db, "teamJoinRequests", requestId(competitionId, uid));
    const nameRef = reservationRef(competitionId, name);
    const membershipRef = doc(db, "teamMemberships", membershipId(competitionId, teamRef.id, uid));

    await runTransaction(db, async (transaction) => {
      const [profileSnapshot, pendingSnapshot, reservationSnapshot] = await Promise.all([
        transaction.get(userRef),
        transaction.get(pendingRef),
        transaction.get(nameRef)
      ]);
      const profile = profileSnapshot.data() as AppUser | undefined;
      if (!profile || profile.participationType !== "player") throw new Error("Solo un giocatore può creare una squadra.");
      if (profile.activeTeamId) throw new Error("Fai già parte di una squadra.");
      if (pendingSnapshot.data()?.status === "pending") throw new Error("Annulla prima la richiesta di ingresso pendente.");
      if (reservationSnapshot.exists()) throw new Error("Esiste già una squadra attiva con questo nome.");

      const snapshot = memberSnapshot(uid, profile);
      transaction.set(teamRef, {
        id: teamRef.id,
        competitionId,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        archivedAt: null
      });
      transaction.set(nameRef, {
        competitionId,
        teamId: teamRef.id,
        name,
        nameNormalized,
        createdAt: serverTimestamp()
      });
      transaction.set(membershipRef, {
        id: membershipRef.id,
        competitionId,
        userId: uid,
        teamId: teamRef.id,
        teammateIds: [],
        teammateSnapshots: [],
        teamName: name,
        startedAt: serverTimestamp(),
        endedAt: null,
        endReason: null
      });
      transaction.update(userRef, { activeTeamId: teamRef.id, updatedAt: serverTimestamp() });
    });
    return { teamId: teamRef.id };
  },

  async requestJoin(competitionId: string, teamId: string) {
    const uid = requireUserId();
    const userRef = doc(db, "users", uid);
    const teamRef = doc(db, "teams", teamId);
    const joinRequestRef = doc(db, "teamJoinRequests", requestId(competitionId, uid));

    await runTransaction(db, async (transaction) => {
      const [profileSnapshot, teamSnapshot, currentRequest] = await Promise.all([
        transaction.get(userRef),
        transaction.get(teamRef),
        transaction.get(joinRequestRef)
      ]);
      const profile = profileSnapshot.data() as AppUser | undefined;
      const team = teamSnapshot.data() as PlayerTeam | undefined;
      if (!profile || profile.participationType !== "player") throw new Error("Solo un giocatore può entrare in una squadra.");
      if (profile.activeTeamId) throw new Error("Fai già parte di una squadra.");
      if (!team || team.competitionId !== competitionId || team.status !== "recruiting") throw new Error("La squadra non cerca più un giocatore.");
      if (currentRequest.data()?.status === "pending") throw new Error("Hai già una richiesta di ingresso pendente.");

      transaction.set(joinRequestRef, {
        id: joinRequestRef.id,
        competitionId,
        teamId,
        requesterId: uid,
        ownerId: team.ownerId,
        requesterSnapshot: memberSnapshot(uid, profile),
        status: "pending",
        createdAt: serverTimestamp(),
        resolvedAt: null
      });
    });
    return { requestId: joinRequestRef.id };
  },

  async cancelRequest(requestIdValue: string) {
    const uid = requireUserId();
    const requestRef = doc(db, "teamJoinRequests", requestIdValue);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(requestRef);
      const request = snapshot.data() as TeamJoinRequest | undefined;
      if (!request || request.requesterId !== uid || request.status !== "pending") throw new Error("Richiesta non trovata.");
      transaction.update(requestRef, { status: "cancelled", resolvedAt: serverTimestamp() });
    });
    return { ok: true as const };
  },

  async resolveRequest(requestIdValue: string, accept: boolean) {
    const uid = requireUserId();
    const requestRef = doc(db, "teamJoinRequests", requestIdValue);
    let acceptedTeamId: string | null = null;
    let resolvedAsAdmin = false;

    await runTransaction(db, async (transaction) => {
      const [requestSnapshot, actorSnapshot] = await Promise.all([
        transaction.get(requestRef),
        transaction.get(doc(db, "users", uid))
      ]);
      const request = requestSnapshot.data() as TeamJoinRequest | undefined;
      const actor = actorSnapshot.data() as AppUser | undefined;
      const isAdmin = actor?.securityRole === "admin" || actor?.role === "admin";
      if (!request || request.status !== "pending") throw new Error("Richiesta non più disponibile.");
      if (request.ownerId !== uid && !isAdmin) throw new Error("Solo un admin o il proprietario può gestire le richieste.");
      resolvedAsAdmin = isAdmin && request.ownerId !== uid;
      if (!accept) {
        transaction.update(requestRef, { status: "rejected", resolvedAt: serverTimestamp() });
        return;
      }

      const teamRef = doc(db, "teams", request.teamId);
      const candidateRef = doc(db, "users", request.requesterId);
      const ownerMembershipRef = doc(db, "teamMemberships", membershipId(request.competitionId, request.teamId, request.ownerId));
      const candidateMembershipRef = doc(db, "teamMemberships", membershipId(request.competitionId, request.teamId, request.requesterId));
      const [teamSnapshot, candidateSnapshot, ownerMembershipSnapshot] = await Promise.all([
        transaction.get(teamRef),
        transaction.get(candidateRef),
        transaction.get(ownerMembershipRef)
      ]);
      const team = teamSnapshot.data() as PlayerTeam | undefined;
      const candidate = candidateSnapshot.data() as AppUser | undefined;
      if (
        !team
        || team.ownerId !== request.ownerId
        || team.status !== "recruiting"
        || team.memberIds.length !== 1
      ) throw new Error("La squadra non ha più posti disponibili.");
      if (candidate?.activeTeamId) throw new Error("Il giocatore è già entrato in un'altra squadra.");

      const ownerSnapshot = team.memberSnapshots.find((member) => member.userId === request.ownerId);
      if (!ownerSnapshot) throw new Error("Il proprietario della squadra non è disponibile.");
      transaction.update(teamRef, {
        memberIds: [request.ownerId, request.requesterId],
        memberSnapshots: [ownerSnapshot, request.requesterSnapshot],
        status: "complete",
        updatedAt: serverTimestamp()
      });
      transaction.update(candidateRef, { activeTeamId: request.teamId, updatedAt: serverTimestamp() });
      transaction.set(candidateMembershipRef, {
        id: candidateMembershipRef.id,
        competitionId: request.competitionId,
        userId: request.requesterId,
        teamId: request.teamId,
        teammateIds: [request.ownerId],
        teammateSnapshots: [ownerSnapshot],
        teamName: team.name,
        startedAt: serverTimestamp(),
        endedAt: null,
        endReason: null
      });
      if (ownerMembershipSnapshot.exists()) {
        transaction.update(ownerMembershipRef, {
          teammateIds: [request.requesterId],
          teammateSnapshots: [request.requesterSnapshot]
        });
      }
      transaction.update(requestRef, { status: "accepted", resolvedAt: serverTimestamp() });
      acceptedTeamId = request.teamId;
    });

    if (acceptedTeamId) {
      const staleQuery = resolvedAsAdmin
        ? query(
            collection(db, "teamJoinRequests"),
            where("teamId", "==", acceptedTeamId),
            where("status", "==", "pending")
          )
        : query(
            collection(db, "teamJoinRequests"),
            where("teamId", "==", acceptedTeamId),
            where("ownerId", "==", uid),
            where("status", "==", "pending")
          );
      const stale = await getDocs(staleQuery);
      const batch = writeBatch(db);
      stale.docs.forEach((item) => batch.update(item.ref, { status: "expired", resolvedAt: serverTimestamp() }));
      if (!stale.empty) await batch.commit();
    }
    return { ok: true as const };
  },

  async leave() {
    const uid = requireUserId();
    const userRef = doc(db, "users", uid);
    await runTransaction(db, async (transaction) => {
      const profileSnapshot = await transaction.get(userRef);
      const profile = profileSnapshot.data() as AppUser | undefined;
      if (!profile?.activeTeamId) throw new Error("Non fai parte di una squadra.");
      const teamRef = doc(db, "teams", profile.activeTeamId);
      const teamSnapshot = await transaction.get(teamRef);
      const team = teamSnapshot.data() as PlayerTeam | undefined;
      transaction.update(userRef, { activeTeamId: null, updatedAt: serverTimestamp() });
      if (!team) return;

      const decision = getTeamAfterMemberLeaves(team, uid);
      const ownMembershipRef = doc(db, "teamMemberships", membershipId(team.competitionId, team.id, uid));
      transaction.update(ownMembershipRef, { endedAt: serverTimestamp(), endReason: "left" });

      if (decision.action === "delete") {
        transaction.delete(teamRef);
        transaction.delete(reservationRef(team.competitionId, team.name));
      } else if (decision.action === "archive") {
        transaction.update(teamRef, {
          memberIds: [],
          memberSnapshots: [],
          status: "archived",
          archivedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        transaction.delete(reservationRef(team.competitionId, team.name));
      } else {
        transaction.update(teamRef, {
          ownerId: decision.ownerId,
          memberIds: decision.memberIds,
          memberSnapshots: team.memberSnapshots.filter((member) => member.userId !== uid),
          status: "recruiting",
          updatedAt: serverTimestamp()
        });
        const teammateId = decision.memberIds[0];
        transaction.update(doc(db, "teamMemberships", membershipId(team.competitionId, team.id, teammateId)), {
          teammateIds: [],
          teammateSnapshots: []
        });
      }
    });
    return { ok: true as const };
  },

  async deleteOrArchive(teamId: string) {
    const uid = requireUserId();
    await runTransaction(db, async (transaction) => {
      const teamRef = doc(db, "teams", teamId);
      const teamSnapshot = await transaction.get(teamRef);
      const team = teamSnapshot.data() as PlayerTeam | undefined;
      if (!team || team.ownerId !== uid) throw new Error("Solo il proprietario può eliminare la squadra.");

      for (const memberId of team.memberIds) {
        transaction.update(doc(db, "users", memberId), { activeTeamId: null, updatedAt: serverTimestamp() });
        transaction.update(doc(db, "teamMemberships", membershipId(team.competitionId, team.id, memberId)), {
          endedAt: serverTimestamp(),
          endReason: "team_archived"
        });
      }
      if (team.usedInCompetition) {
        transaction.update(teamRef, {
          memberIds: [],
          memberSnapshots: [],
          status: "archived",
          archivedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        transaction.delete(teamRef);
      }
      transaction.delete(reservationRef(team.competitionId, team.name));
    });
    return { ok: true as const };
  },

  async exclude(competitionId: string, teamId: string) {
    const uid = requireUserId();
    const teamRef = doc(db, "teams", teamId);
    const competitionRef = doc(db, "competitions", competitionId);
    const adminRef = doc(db, "users", uid);
    const [matchesSnapshot, pendingRequestsSnapshot] = await Promise.all([
      getDocs(collection(db, "competitions", competitionId, "matches")),
      getDocs(query(
        collection(db, "teamJoinRequests"),
        where("competitionId", "==", competitionId),
        where("status", "==", "pending")
      ))
    ]);

    await runTransaction(db, async (transaction) => {
      const [teamSnapshot, competitionSnapshot, adminSnapshot] = await Promise.all([
        transaction.get(teamRef),
        transaction.get(competitionRef),
        transaction.get(adminRef)
      ]);
      const team = teamSnapshot.data() as PlayerTeam | undefined;
      const competition = competitionSnapshot.data() as TournamentSettings | undefined;
      const admin = adminSnapshot.data() as AppUser | undefined;

      if (!team || !competition) {
        throw new Error("Squadra o competizione non trovata.");
      }
      if (admin?.securityRole !== "admin" && admin?.role !== "admin") {
        throw new Error("Operazione riservata agli amministratori.");
      }

      const eligibility = canExcludeTeam({
        competitionStage: competition.competitionStage,
        matchCount: matchesSnapshot.size,
        teamCompetitionId: team.competitionId,
        activeCompetitionId: competitionId,
        teamStatus: team.status
      });

      if (!eligibility.allowed) {
        const messages = {
          "team/competition-started": "La competizione è già iniziata.",
          "team/schedule-generated": "Il calendario è già stato generato.",
          "team/wrong-competition": "La squadra appartiene a un'altra edizione.",
          "team/already-unavailable": "La squadra è già esclusa o archiviata."
        } as const;
        throw new Error(messages[eligibility.reason]);
      }

      const requests = pendingRequestsSnapshot.docs.map((item) => ({
        id: item.id,
        teamId: String(item.data().teamId ?? ""),
        requesterId: String(item.data().requesterId ?? ""),
        status: String(item.data().status ?? "")
      }));
      const plan = buildTeamExclusionPlan({
        team,
        competitionTeamIds: competition.teamIds ?? [],
        requests
      });
      const memberRefs = plan.formerMemberIds.map((memberId) => doc(db, "users", memberId));
      const membershipRefs = plan.formerMemberIds.map((memberId) => (
        doc(db, "teamMemberships", membershipId(competitionId, teamId, memberId))
      ));
      const requestRefs = plan.requestIdsToExpire.map((requestIdValue) => (
        doc(db, "teamJoinRequests", requestIdValue)
      ));
      const [memberSnapshots, membershipSnapshots, requestSnapshots] = await Promise.all([
        Promise.all(memberRefs.map((ref) => transaction.get(ref))),
        Promise.all(membershipRefs.map((ref) => transaction.get(ref))),
        Promise.all(requestRefs.map((ref) => transaction.get(ref)))
      ]);

      memberSnapshots.forEach((memberSnapshot) => {
        if (memberSnapshot.data()?.activeTeamId !== teamId) {
          throw new Error("La composizione della squadra è cambiata. Ricarica la pagina.");
        }
      });

      transaction.update(teamRef, {
        status: "excluded",
        formerMemberIds: plan.formerMemberIds,
        formerMemberSnapshots: plan.formerMemberSnapshots,
        memberIds: [],
        memberSnapshots: [],
        excludedAt: serverTimestamp(),
        excludedBy: uid,
        updatedAt: serverTimestamp()
      });
      transaction.update(competitionRef, {
        teamIds: plan.nextCompetitionTeamIds,
        groupDrawAssignments: Object.fromEntries(
          Object.entries(competition.groupDrawAssignments ?? {})
            .filter(([assignedTeamId]) => assignedTeamId !== teamId)
        ),
        updatedAt: serverTimestamp()
      });
      memberRefs.forEach((memberRef) => {
        transaction.update(memberRef, {
          activeTeamId: null,
          updatedAt: serverTimestamp()
        });
      });
      membershipSnapshots.forEach((membershipSnapshot) => {
        if (membershipSnapshot.exists()) {
          transaction.update(membershipSnapshot.ref, {
            endedAt: serverTimestamp(),
            endReason: "team_excluded"
          });
        }
      });
      requestSnapshots.forEach((requestSnapshot) => {
        if (requestSnapshot.exists() && requestSnapshot.data().status === "pending") {
          transaction.update(requestSnapshot.ref, {
            status: "expired",
            resolvedAt: serverTimestamp()
          });
        }
      });
      transaction.delete(reservationRef(competitionId, team.name));
    });

    return { ok: true as const };
  }
};
