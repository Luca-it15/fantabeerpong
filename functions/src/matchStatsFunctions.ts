import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireProfile } from "./auth.js";
import { appError } from "./errors.js";
import { validateStatsPayload, type PlayerStatInput } from "./matchStatsRules.js";

type MatchForStats = {
  status?: unknown;
  winnerTeamId?: unknown;
  homeScore?: unknown;
  awayScore?: unknown;
};

export function isOfficialMatchForStats(match: MatchForStats): boolean {
  return match.status === "completed"
    && typeof match.winnerTeamId === "string"
    && match.winnerTeamId.trim().length > 0
    && typeof match.homeScore === "number"
    && Number.isFinite(match.homeScore)
    && typeof match.awayScore === "number"
    && Number.isFinite(match.awayScore);
}

type OfficialMatchStatsSnapshot = {
  homeTeamId: string;
  awayTeamId: string;
  winnerTeamId: string;
  resultVersion?: number;
  statsVersion?: number;
};

type BuildMatchStatsTransactionPayloadInput = {
  competitionId: string;
  matchId: string;
  homePlayers: PlayerStatInput[];
  awayPlayers: PlayerStatInput[];
  officialMatch: OfficialMatchStatsSnapshot;
  userIdByParticipant: ReadonlyMap<string, string | null>;
};

export function buildMatchStatsTransactionPayload(
  input: BuildMatchStatsTransactionPayloadInput
) {
  const version = Number(input.officialMatch.statsVersion ?? 0) + 1;
  const resultVersion = Number(input.officialMatch.resultVersion ?? 0);
  const allPlayers = [
    ...input.homePlayers.map((player) => ({
      ...player,
      teamId: input.officialMatch.homeTeamId
    })),
    ...input.awayPlayers.map((player) => ({
      ...player,
      teamId: input.officialMatch.awayTeamId
    }))
  ];
  const rebuildUserIds = [
    ...new Set(
      allPlayers
        .map((player) => input.userIdByParticipant.get(player.participantId) ?? null)
        .filter((userId): userId is string => Boolean(userId))
    )
  ];

  return {
    version,
    matchPatch: {
      playerStats: { home: input.homePlayers, away: input.awayPlayers },
      statsVersion: version,
      statsResultVersion: resultVersion
    },
    statEvents: allPlayers.map((player) => ({
      competitionId: input.competitionId,
      matchId: input.matchId,
      participantId: player.participantId,
      userId: input.userIdByParticipant.get(player.participantId) ?? null,
      teamId: player.teamId,
      matchWon: player.teamId === input.officialMatch.winnerTeamId,
      cupsHit: player.cupsHit,
      cupsDefended: player.cupsDefended,
      version,
      resultVersion
    })),
    rebuildUserIds
  };
}

export async function rebuildUserStats(userId: string) {
  const db = getFirestore();
  const user = await db.doc(`users/${userId}`).get();
  if (!user.exists) return;
  const events = await db.collection("statEvents").where("userId", "==", userId).get();
  const stats = events.docs.reduce((total, event) => {
    const data = event.data();
    return {
      matchesWon: total.matchesWon + (data.matchWon ? 1 : 0),
      cupsHit: total.cupsHit + Number(data.cupsHit ?? 0),
      cupsDefended: total.cupsDefended + Number(data.cupsDefended ?? 0)
    };
  }, { matchesWon: 0, cupsHit: 0, cupsDefended: 0 });
  await Promise.all([
    db.doc(`users/${userId}`).set({ stats, updatedAt: FieldValue.serverTimestamp() }, { merge: true }),
    db.doc(`publicProfiles/${userId}`).set({ stats, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
  ]);
}

export const saveMatchStats = onCall({ region: "europe-west1" }, async (request) => {
  const { profile } = await requireProfile(request);
  if (profile.securityRole !== "admin" && profile.securityRole !== "marker") {
    throw appError("match/score-role-required", "Non puoi inserire risultati.", "permission-denied");
  }
  const { competitionId, matchId, homePlayers, awayPlayers } = request.data ?? {};
  if (typeof competitionId !== "string" || typeof matchId !== "string") {
    throw appError("match/invalid-id", "Partita non valida.", "invalid-argument");
  }
  const db = getFirestore();
  const matchRef = db.doc(`competitions/${competitionId}/matches/${matchId}`);
  const transactionResult = await db.runTransaction(async (transaction) => {
    const matchSnapshot = await transaction.get(matchRef);
    if (!matchSnapshot.exists) {
      throw appError("match/not-found", "Partita non trovata.", "not-found");
    }
    const match = matchSnapshot.data()!;
    if (!isOfficialMatchForStats(match)) {
      throw appError(
        "match/result-not-official",
        "Il risultato della partita non è ancora ufficiale."
      );
    }
    if (typeof match.homeTeamId !== "string" || typeof match.awayTeamId !== "string") {
      throw appError("match/missing-team-members", "Le squadre devono avere due giocatori registrati.");
    }

    const [homeTeam, awayTeam] = await transaction.getAll(
      db.doc(`teams/${match.homeTeamId}`),
      db.doc(`teams/${match.awayTeamId}`)
    );
    const participantIds = (team: FirebaseFirestore.DocumentSnapshot) => {
      const data = team.data() ?? {};
      return (data.memberIds ?? data.playerIds ?? []).slice(0, 2) as string[];
    };
    const expectedHomeIds = participantIds(homeTeam);
    const expectedAwayIds = participantIds(awayTeam);
    if (expectedHomeIds.length !== 2 || expectedAwayIds.length !== 2) {
      throw appError("match/missing-team-members", "Le squadre devono avere due giocatori registrati.");
    }

    const payload = {
      stage: match.stage,
      homeCupsRemaining: match.homeScore,
      awayCupsRemaining: match.awayScore,
      homePlayers: homePlayers as PlayerStatInput[],
      awayPlayers: awayPlayers as PlayerStatInput[],
      expectedHomeIds,
      expectedAwayIds
    };
    const errors = validateStatsPayload(payload);
    if (errors.length > 0) {
      throw appError(errors[0], "Le statistiche non rispettano il risultato.", "invalid-argument");
    }

    const allParticipantIds = [
      ...payload.homePlayers.map((player) => player.participantId),
      ...payload.awayPlayers.map((player) => player.participantId)
    ];
    const userSnapshots = await transaction.getAll(
      ...allParticipantIds.map((participantId) => db.doc(`users/${participantId}`))
    );
    const userIdByParticipant = new Map<string, string | null>();
    const missingUserIds: string[] = [];
    userSnapshots.forEach((userSnapshot, index) => {
      const participantId = allParticipantIds[index];
      if (userSnapshot.exists) {
        userIdByParticipant.set(participantId, participantId);
      } else {
        missingUserIds.push(participantId);
      }
    });
    if (missingUserIds.length > 0) {
      const legacySnapshots = await transaction.getAll(
        ...missingUserIds.map((participantId) => db.doc(`players/${participantId}`))
      );
      legacySnapshots.forEach((legacySnapshot, index) => {
        userIdByParticipant.set(
          missingUserIds[index],
          legacySnapshot.data()?.linkedUserId ?? null
        );
      });
    }

    const writePayload = buildMatchStatsTransactionPayload({
      competitionId,
      matchId,
      homePlayers: payload.homePlayers,
      awayPlayers: payload.awayPlayers,
      officialMatch: {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        winnerTeamId: match.winnerTeamId,
        resultVersion: match.resultVersion,
        statsVersion: match.statsVersion
      },
      userIdByParticipant
    });

    writePayload.statEvents.forEach((event) => {
      transaction.set(
        db.doc(`statEvents/${competitionId}_${matchId}_${event.participantId}`),
        { ...event, updatedAt: FieldValue.serverTimestamp() }
      );
    });
    transaction.update(matchRef, {
      ...writePayload.matchPatch,
      updatedAt: FieldValue.serverTimestamp()
    });
    return {
      version: writePayload.version,
      rebuildUserIds: writePayload.rebuildUserIds
    };
  });

  await Promise.all(transactionResult.rebuildUserIds.map(rebuildUserStats));
  return { ok: true, version: transactionResult.version };
});
