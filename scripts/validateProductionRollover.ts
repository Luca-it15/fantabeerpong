import { readFileSync } from "node:fs";
import { initializeApp } from "firebase/app";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore
} from "firebase/firestore";
import { buildHallOfFameSnapshot, buildNextEditionDraft } from "../src/domain/hallOfFame/hallOfFame";
import { buildFantasyRanking } from "../src/utils/scoring";
import {
  normalizeCompetitionData,
  normalizeFantasyRoster,
  normalizeTeamData
} from "../src/services/mappers/tournamentMappers";
import type { MainSettings, Match } from "../src/types/domain";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const separator = line.indexOf("=");
      return [line.slice(0, separator), line.slice(separator + 1)];
    })
);

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID
});
const db = getFirestore(app);
const settingsSnapshot = await getDoc(doc(db, "settings", "main"));
const settings = settingsSnapshot.data() as MainSettings;

if (!settings.activeCompetitionId) {
  throw new Error("Nessuna competizione attiva in produzione.");
}

const competitionId = settings.activeCompetitionId;
const [competitionSnapshot, teamsSnapshot, matchesSnapshot, rostersSnapshot] = await Promise.all([
  getDoc(doc(db, "competitions", competitionId)),
  getDocs(collection(db, "teams")),
  getDocs(collection(db, "competitions", competitionId, "matches")),
  getDocs(collection(db, "competitions", competitionId, "fantasyTeams"))
]);

if (!competitionSnapshot.exists()) {
  throw new Error("Competizione attiva non trovata.");
}

const competition = normalizeCompetitionData(competitionId, competitionSnapshot.data());
const selectedTeamIds = new Set(competition.teamIds);
const teams = teamsSnapshot.docs
  .map((item) => normalizeTeamData(item.id, item.data()))
  .filter((item) => selectedTeamIds.has(item.id));
const matches = matchesSnapshot.docs.map((item) => ({
  id: item.id,
  ...item.data()
} as Match));
const rosters = rostersSnapshot.docs.map((item) => normalizeFantasyRoster(item.data() as never));
const ranking = buildFantasyRanking(rosters, teams, matches, competition);
const snapshot = buildHallOfFameSnapshot({
  competition,
  editionNumber: 10,
  teams,
  matches,
  fantasyRanking: ranking
});
const nextEdition = buildNextEditionDraft(competition, 11);

console.log(JSON.stringify({
  sourceCompetitionId: competition.id,
  sourceName: competition.name,
  beerPongPodium: snapshot.beerPongPodium.map((entry) => ({
    placement: entry.placement,
    team: entry.team.name
  })),
  fantasyPodium: snapshot.fantasyPodium.map((entry) => ({
    placement: entry.placement,
    displayName: entry.displayName,
    points: entry.points
  })),
  nextEdition: {
    name: nextEdition.name,
    teamCount: nextEdition.teamIds.length,
    stage: nextEdition.competitionStage
  }
}, null, 2));
