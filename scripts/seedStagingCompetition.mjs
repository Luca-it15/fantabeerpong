import fs from "node:fs";
import process from "node:process";
import { deleteApp, getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  updateProfile
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where
} from "firebase/firestore";

const EXPECTED_PROJECT_ID = "fantabeerpong-staging";
const TEAM_COUNT = 20;
const PASSWORD = process.env.STAGING_SEED_PASSWORD;
if (!PASSWORD) {
  throw new Error("Imposta STAGING_SEED_PASSWORD prima di creare gli account di prova.");
}

const teamNames = [
  "Bicchieri Ribelli",
  "Luppolo Selvaggio",
  "Pong Fiction",
  "I Senza Fondo",
  "Birra e Gloria",
  "Tavolo Reale",
  "Gli Spillatori",
  "Palle in Botte",
  "Malto Matto",
  "The Last Cup",
  "Schiuma Libera",
  "Ponghisti Anonimi",
  "Doppio Rimbalzo",
  "I Fuori Bicchiere",
  "Golden Pints",
  "Red Cup Crew",
  "Gli Assetati",
  "Birra Nostra",
  "Sudden Drink",
  "Finale Amaro"
];

const playerNames = [
  "Andrea Rossi", "Marco Bianchi",
  "Luca Romano", "Davide Ferrari",
  "Matteo Esposito", "Simone Ricci",
  "Federico Marino", "Alessio Greco",
  "Gabriele Bruno", "Stefano Gallo",
  "Riccardo Conti", "Michele De Luca",
  "Nicola Costa", "Emanuele Giordano",
  "Tommaso Rizzo", "Daniele Lombardi",
  "Filippo Moretti", "Giacomo Barbieri",
  "Leonardo Fontana", "Pietro Santoro",
  "Francesco Caruso", "Salvatore Martini",
  "Antonio Leone", "Giuseppe Longo",
  "Elena Villa", "Giulia Serra",
  "Sara Coppola", "Martina Ferrara",
  "Chiara D'Angelo", "Alice Bianco",
  "Sofia Grassi", "Aurora Testa",
  "Beatrice Parisi", "Camilla Amato",
  "Noemi Bellini", "Ilaria Monti",
  "Valentina Fabbri", "Giorgia Sala",
  "Marta Donati", "Elisa Fiore"
];

function loadEnv(filePath) {
  return Object.fromEntries(
    fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator), line.slice(separator + 1)];
      })
  );
}

function firebaseConfig(env) {
  return {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID
  };
}

function normalizeTeamName(value) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("it");
}

function buildTeamNameReservationKey(value) {
  const normalized = normalizeTeamName(value);
  let hash = 2166136261;
  for (let index = 0; index < normalized.length; index += 1) {
    hash ^= normalized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `name-${(hash >>> 0).toString(16).padStart(8, "0")}-${normalized.length}`;
}

function membershipId(competitionId, teamId, userId) {
  return `${competitionId}_${teamId}_${userId}`;
}

function memberSnapshot(userId, displayName) {
  return {
    userId,
    legacyPlayerId: null,
    displayName,
    profileImageUrl: null
  };
}

async function authenticate(config, appName, email, displayName) {
  const existing = getApps().find((app) => app.name === appName);
  if (existing) await deleteApp(existing);

  const app = initializeApp(config, appName);
  const auth = getAuth(app);
  let credential;
  try {
    credential = await createUserWithEmailAndPassword(auth, email, PASSWORD);
  } catch (error) {
    if (error?.code !== "auth/email-already-in-use") throw error;
    credential = await signInWithEmailAndPassword(auth, email, PASSWORD);
  }

  await updateProfile(credential.user, { displayName });
  const db = getFirestore(app);
  const profile = {
    uid: credential.user.uid,
    email,
    username: displayName,
    usernameNormalized: displayName.toLocaleLowerCase("it"),
    displayName,
    role: "player",
    securityRole: "user",
    participationType: "player",
    profileImageUrl: null,
    authProviders: ["password"],
    canChangePassword: true,
    onboardingCompleted: true,
    activeTeamId: null,
    linkedLegacyPlayerId: null,
    stats: { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
    updatedAt: serverTimestamp()
  };
  const profileRef = doc(db, "users", credential.user.uid);
  const currentProfile = await getDoc(profileRef);

  if (!currentProfile.exists()) {
    await setDoc(profileRef, { ...profile, createdAt: serverTimestamp() });
    await setDoc(doc(db, "publicProfiles", credential.user.uid), {
      uid: credential.user.uid,
      username: displayName,
      profileImageUrl: null,
      participationType: "player",
      stats: profile.stats,
      updatedAt: serverTimestamp()
    });
  } else if (currentProfile.data().activeTeamId === undefined) {
    await setDoc(profileRef, profile, { merge: true });
  }

  return { app, auth, db, user: credential.user };
}

async function createRecruitingTeam(owner, competitionId, teamId, teamName, ownerName) {
  const teamRef = doc(owner.db, "teams", teamId);
  const existingTeam = await getDoc(teamRef);
  if (existingTeam.exists()) return existingTeam.data();

  const ownerRef = doc(owner.db, "users", owner.user.uid);
  const reservationRef = doc(
    owner.db,
    "competitions",
    competitionId,
    "teamNames",
    buildTeamNameReservationKey(teamName)
  );
  const ownerMembershipRef = doc(
    owner.db,
    "teamMemberships",
    membershipId(competitionId, teamId, owner.user.uid)
  );
  const ownerSnapshot = memberSnapshot(owner.user.uid, ownerName);

  await runTransaction(owner.db, async (transaction) => {
    const [profileSnapshot, teamSnapshot, reservationSnapshot] = await Promise.all([
      transaction.get(ownerRef),
      transaction.get(teamRef),
      transaction.get(reservationRef)
    ]);
    if (teamSnapshot.exists()) return;
    const activeTeamId = profileSnapshot.data()?.activeTeamId ?? null;
    if (activeTeamId && activeTeamId !== teamId) {
      throw new Error(`${ownerName} appartiene già alla squadra ${activeTeamId}`);
    }
    if (reservationSnapshot.exists() && reservationSnapshot.data()?.teamId !== teamId) {
      throw new Error(`Il nome "${teamName}" è già riservato`);
    }

    transaction.set(teamRef, {
      id: teamId,
      competitionId,
      name: teamName,
      nameNormalized: normalizeTeamName(teamName),
      imageUrl: null,
      ownerId: owner.user.uid,
      memberIds: [owner.user.uid],
      memberSnapshots: [ownerSnapshot],
      status: "recruiting",
      usedInCompetition: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      archivedAt: null
    });
    transaction.set(reservationRef, {
      competitionId,
      teamId,
      name: teamName,
      nameNormalized: normalizeTeamName(teamName),
      createdAt: serverTimestamp()
    });
    transaction.set(ownerMembershipRef, {
      id: ownerMembershipRef.id,
      competitionId,
      userId: owner.user.uid,
      teamId,
      teammateIds: [],
      teammateSnapshots: [],
      teamName,
      startedAt: serverTimestamp(),
      endedAt: null,
      endReason: null
    });
    transaction.update(ownerRef, {
      activeTeamId: teamId,
      updatedAt: serverTimestamp()
    });
  });

  return (await getDoc(teamRef)).data();
}

async function completeTeam(owner, candidate, competitionId, teamId, teamName, ownerName, candidateName) {
  const teamRef = doc(owner.db, "teams", teamId);
  const currentTeam = await getDoc(teamRef);
  if (
    currentTeam.data()?.status === "complete"
    && currentTeam.data()?.memberIds?.includes(candidate.user.uid)
  ) return;

  const requestId = `${competitionId}_${candidate.user.uid}`;
  const candidateRequestRef = doc(candidate.db, "teamJoinRequests", requestId);
  const candidateProfileRef = doc(candidate.db, "users", candidate.user.uid);
  const candidateSnapshot = memberSnapshot(candidate.user.uid, candidateName);

  await runTransaction(candidate.db, async (transaction) => {
    const [profileSnapshot, teamSnapshot, requestSnapshot] = await Promise.all([
      transaction.get(candidateProfileRef),
      transaction.get(doc(candidate.db, "teams", teamId)),
      transaction.get(candidateRequestRef)
    ]);
    const activeTeamId = profileSnapshot.data()?.activeTeamId ?? null;
    if (activeTeamId && activeTeamId !== teamId) {
      throw new Error(`${candidateName} appartiene già alla squadra ${activeTeamId}`);
    }
    if (teamSnapshot.data()?.status === "complete") return;
    if (requestSnapshot.data()?.status === "pending") return;

    transaction.set(candidateRequestRef, {
      id: requestId,
      competitionId,
      teamId,
      requesterId: candidate.user.uid,
      ownerId: owner.user.uid,
      requesterSnapshot: candidateSnapshot,
      status: "pending",
      createdAt: serverTimestamp(),
      resolvedAt: null
    });
  });

  const ownerRequestRef = doc(owner.db, "teamJoinRequests", requestId);
  const ownerProfileSnapshot = memberSnapshot(owner.user.uid, ownerName);
  const ownerMembershipRef = doc(
    owner.db,
    "teamMemberships",
    membershipId(competitionId, teamId, owner.user.uid)
  );
  const candidateMembershipRef = doc(
    owner.db,
    "teamMemberships",
    membershipId(competitionId, teamId, candidate.user.uid)
  );
  const candidateRefFromOwner = doc(owner.db, "users", candidate.user.uid);

  await runTransaction(owner.db, async (transaction) => {
    const [teamSnapshot, requestSnapshot, candidateProfileSnapshot] = await Promise.all([
      transaction.get(teamRef),
      transaction.get(ownerRequestRef),
      transaction.get(candidateRefFromOwner)
    ]);
    const team = teamSnapshot.data();
    if (team?.status === "complete" && team.memberIds?.includes(candidate.user.uid)) return;
    if (requestSnapshot.data()?.status !== "pending") {
      throw new Error(`Richiesta pendente non disponibile per ${candidateName}`);
    }
    const activeTeamId = candidateProfileSnapshot.data()?.activeTeamId ?? null;
    if (activeTeamId && activeTeamId !== teamId) {
      throw new Error(`${candidateName} appartiene già alla squadra ${activeTeamId}`);
    }

    transaction.update(teamRef, {
      memberIds: [owner.user.uid, candidate.user.uid],
      memberSnapshots: [ownerProfileSnapshot, candidateSnapshot],
      status: "complete",
      updatedAt: serverTimestamp()
    });
    transaction.update(candidateRefFromOwner, {
      activeTeamId: teamId,
      updatedAt: serverTimestamp()
    });
    transaction.set(candidateMembershipRef, {
      id: candidateMembershipRef.id,
      competitionId,
      userId: candidate.user.uid,
      teamId,
      teammateIds: [owner.user.uid],
      teammateSnapshots: [ownerProfileSnapshot],
      teamName,
      startedAt: serverTimestamp(),
      endedAt: null,
      endReason: null
    });
    transaction.update(ownerMembershipRef, {
      teammateIds: [candidate.user.uid],
      teammateSnapshots: [candidateSnapshot]
    });
    transaction.update(ownerRequestRef, {
      status: "accepted",
      resolvedAt: serverTimestamp()
    });
  });
}

async function main() {
  const env = loadEnv(".env.staging");
  const config = firebaseConfig(env);
  if (config.projectId !== EXPECTED_PROJECT_ID) {
    throw new Error(`Progetto non consentito: ${config.projectId || "<mancante>"}`);
  }

  const controlApp = initializeApp(config, "staging-seed-control");
  const controlDb = getFirestore(controlApp);
  const settingsSnapshot = await getDoc(doc(controlDb, "settings", "main"));
  const competitionId = settingsSnapshot.data()?.activeCompetitionId;
  if (!competitionId) throw new Error("Nessuna competizione attiva in staging");

  const competitionSnapshot = await getDoc(doc(controlDb, "competitions", competitionId));
  if (!competitionSnapshot.exists()) throw new Error("La competizione attiva non esiste");
  if (competitionSnapshot.data().competitionStage !== "setup") {
    throw new Error(`La competizione è in stato ${competitionSnapshot.data().competitionStage}, non setup`);
  }

  console.log(`Progetto: ${config.projectId}`);
  console.log(`Competizione: ${competitionSnapshot.data().name} (${competitionId})`);

  for (let index = 0; index < TEAM_COUNT; index += 1) {
    const number = String(index + 1).padStart(2, "0");
    const teamId = `seed-${competitionId}-${number}`;
    const ownerName = playerNames[index * 2];
    const candidateName = playerNames[index * 2 + 1];
    const ownerEmail = `seed.${competitionId.toLowerCase()}.${number}.a@example.com`;
    const candidateEmail = `seed.${competitionId.toLowerCase()}.${number}.b@example.com`;

    const owner = await authenticate(config, `seed-owner-${number}`, ownerEmail, ownerName);
    const candidate = await authenticate(config, `seed-candidate-${number}`, candidateEmail, candidateName);
    try {
      await createRecruitingTeam(owner, competitionId, teamId, teamNames[index], ownerName);
      await completeTeam(
        owner,
        candidate,
        competitionId,
        teamId,
        teamNames[index],
        ownerName,
        candidateName
      );
      console.log(`[${number}/${TEAM_COUNT}] ${teamNames[index]}: completa`);
    } finally {
      await deleteApp(owner.app);
      await deleteApp(candidate.app);
    }
  }

  const seededTeams = await getDocs(query(
    collection(controlDb, "teams"),
    where("competitionId", "==", competitionId),
    where("status", "==", "complete")
  ));
  const expectedIds = new Set(
    Array.from({ length: TEAM_COUNT }, (_, index) =>
      `seed-${competitionId}-${String(index + 1).padStart(2, "0")}`
    )
  );
  const completedSeedTeams = seededTeams.docs.filter((item) => expectedIds.has(item.id));
  if (completedSeedTeams.length !== TEAM_COUNT) {
    throw new Error(`Verifica fallita: ${completedSeedTeams.length}/${TEAM_COUNT} squadre seed complete`);
  }

  console.log(`Verifica completata: ${completedSeedTeams.length} squadre seed complete.`);
  await deleteApp(controlApp);
}

main().catch(async (error) => {
  console.error(error);
  await Promise.all(getApps().map((app) => deleteApp(app).catch(() => undefined)));
  process.exitCode = 1;
});
