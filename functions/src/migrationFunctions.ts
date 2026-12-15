import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "./auth.js";

export const backfillUserProfiles = onCall({ region: "europe-west1", timeoutSeconds: 540 }, async (request) => {
  await requireAdmin(request);
  const db = getFirestore();
  const users = await db.collection("users").get();
  let batch = db.batch();
  let batchSize = 0;
  let updated = 0;
  for (const user of users.docs) {
    const data = user.data();
    const username = data.username ?? data.displayName ?? data.email ?? "Giocatore";
    const securityRole = data.securityRole ?? (data.role === "player" ? "user" : data.role ?? "user");
    batch.set(user.ref, {
      username,
      usernameNormalized: username.toLocaleLowerCase("it"),
      securityRole,
      participationType: data.participationType ?? null,
      profileImageUrl: data.profileImageUrl ?? null,
      authProviders: data.authProviders ?? [],
      canChangePassword: data.canChangePassword ?? false,
      activeTeamId: data.activeTeamId ?? null,
      linkedLegacyPlayerId: data.linkedLegacyPlayerId ?? null,
      stats: data.stats ?? { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
      onboardingCompleted: data.onboardingCompleted ?? false,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    batchSize += 1;
    updated += 1;
    if (batchSize === 400) {
      await batch.commit();
      batch = db.batch();
      batchSize = 0;
    }
  }
  if (batchSize > 0) await batch.commit();
  return { updated };
});

export const backfillLegacyTeams = onCall({ region: "europe-west1", timeoutSeconds: 540 }, async (request) => {
  await requireAdmin(request);
  const db = getFirestore();
  const [teams, competitions] = await Promise.all([
    db.collection("teams").get(),
    db.collection("competitions").get()
  ]);
  const usedTeamIds = new Set<string>();
  competitions.docs.forEach((competition) => {
    (competition.data().teamIds ?? []).forEach((teamId: string) => usedTeamIds.add(teamId));
  });
  let batch = db.batch();
  let batchSize = 0;
  for (const team of teams.docs) {
    const data = team.data();
    const memberIds = data.memberIds ?? data.playerIds ?? [];
    batch.set(team.ref, {
      nameNormalized: data.nameNormalized ?? String(data.name ?? "").trim().toLocaleLowerCase("it"),
      memberIds,
      memberSnapshots: data.memberSnapshots ?? data.playerSummaries ?? [],
      ownerId: data.ownerId ?? memberIds[0] ?? null,
      status: data.status ?? (memberIds.length === 2 ? "complete" : "recruiting"),
      usedInCompetition: data.usedInCompetition ?? usedTeamIds.has(team.id),
      archivedAt: data.archivedAt ?? null,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    batchSize += 1;
    if (batchSize === 400) {
      await batch.commit();
      batch = db.batch();
      batchSize = 0;
    }
  }
  if (batchSize > 0) await batch.commit();
  return { updated: teams.size };
});
