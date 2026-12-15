import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type {
  AppUser,
  FantasyRankingRow,
  FantasyRoster,
  HallOfFameSnapshot,
  MainSettings,
  Match,
  Player,
  Team,
  TournamentSettings,
  UserRole
} from "../types/domain";
import {
  buildEditionRolloverCleanup,
  buildHallOfFameSnapshot,
  buildNextEditionDraft
} from "../domain/hallOfFame/hallOfFame";
import {
  buildTeamNameReservationKey,
  getEligibleTournamentTeams
} from "../domain/teams/teamRules";
import { assignMatchesToTables, selectActiveMatchesByTable } from "../domain/tournament/tables";
import {
  generateChampionsKnockoutMatches,
  generateChampionsLeagueMatches,
  hasCompleteQualifications
} from "../domain/tournament/championsLeague";
import {
  applyGroupDrawAssignments,
  applyQualifiedTeamSeedsToKnockout,
  computeGroupStandings,
  doCompetitionsOverlap,
  generateGroupAssignments,
  generateGroupStageKnockoutMatches,
  generateGroupStageMatches,
  generateKnockoutMatches,
  getKnockoutRoundOrders,
  getMatchStageSortOrder,
  getQualifiedTeamSeeds,
  hasCompletedGroupStage,
  hasCompletedShotoutPhase,
  resetCompetitionMatches,
  resolveKnockoutAdvancement,
  sanitizeGroupDrawAssignments,
  synchronizeShotoutMatches
} from "../utils/tournament";
import { buildFullName, normalizeList, normalizeText } from "../utils/text";
import {
  buildPlayerSortName,
  normalizeCompetitionData,
  normalizeFantasyRoster,
  normalizeHallOfFameSnapshot,
  normalizePlayerData,
  normalizeTeamData
} from "./mappers/tournamentMappers";

const mainSettingsRef = doc(db, "settings", "main");
const playersRef = collection(db, "players");
const teamsRef = collection(db, "teams");
const competitionsRef = collection(db, "competitions");
const hallOfFameRef = collection(db, "hallOfFame");
const usersRef = collection(db, "users");

function competitionRef(competitionId: string) {
  return doc(db, "competitions", competitionId);
}

function competitionMatchesRef(competitionId: string) {
  return collection(db, "competitions", competitionId, "matches");
}

function competitionFantasyTeamsRef(competitionId: string) {
  return collection(db, "competitions", competitionId, "fantasyTeams");
}

async function ensureCompetitionWindowAvailable(settings: TournamentSettings) {
  const snapshot = await getDocs(competitionsRef);
  const competitions = snapshot.docs.map((item) => normalizeCompetitionData(item.id, item.data() as TournamentSettings));
  const overlapping = competitions.find((competition) => competition.id !== settings.id && doCompetitionsOverlap(competition, settings));

  if (overlapping) {
    throw new Error(`L'intervallo selezionato si sovrappone alla competizione ${overlapping.name}.`);
  }
}

async function loadCompetitionSettings(competitionId: string): Promise<TournamentSettings> {
  const snapshot = await getDoc(competitionRef(competitionId));

  if (!snapshot.exists()) {
    throw new Error("Competizione non trovata.");
  }

  return normalizeCompetitionData(snapshot.id, snapshot.data() as TournamentSettings);
}

async function clearMatches(competitionId: string) {
  const snapshot = await getDocs(competitionMatchesRef(competitionId));

  if (snapshot.empty) {
    return;
  }

  const batch = writeBatch(db);
  snapshot.docs.forEach((item) => batch.delete(item.ref));
  await batch.commit();
}

export function buildTournamentStoppedPatch() {
  return {
    tournamentStartedAt: null,
    activeMatchIdsByTable: {}
  };
}

export function toFirestoreMatchPayload(match: Match) {
  const payload: Record<string, unknown> = {
    id: match.id,
    stage: match.stage,
    stageLabel: match.stageLabel,
    roundOrder: match.roundOrder,
    pairOrder: match.pairOrder,
    leg: match.leg,
    groupId: match.groupId,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeTeamName: match.homeTeamName,
    awayTeamName: match.awayTeamName,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    winnerTeamId: match.winnerTeamId,
    status: match.status,
    nextMatchId: match.nextMatchId,
    nextSlot: match.nextSlot,
    homeSeedLabel: match.homeSeedLabel ?? null,
    awaySeedLabel: match.awaySeedLabel ?? null,
    tableNumber: match.tableNumber ?? null,
    tableOrder: match.tableOrder ?? null,
    timerStartedAt: match.timerStartedAt ?? null,
    timerDurationSeconds: match.timerDurationSeconds ?? null,
    completedAt: match.completedAt ?? null
  };

  if (match.createdAt !== undefined) {
    payload.createdAt = match.createdAt;
  }

  return payload;
}

function normalizePositiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1
    ? value
    : null;
}

export function normalizeSubscribedMatch(
  id: string,
  raw: Partial<Omit<Match, "id">> & Record<string, unknown>
): Match {
  const match = raw as Omit<Match, "id">;
  return {
    ...match,
    id,
    stageLabel: normalizeText(match.stageLabel),
    homeTeamName: normalizeText(match.homeTeamName),
    awayTeamName: normalizeText(match.awayTeamName),
    homeSeedLabel: match.homeSeedLabel ? normalizeText(match.homeSeedLabel) : null,
    awaySeedLabel: match.awaySeedLabel ? normalizeText(match.awaySeedLabel) : null,
    tableNumber: normalizePositiveInteger(raw.tableNumber),
    tableOrder: normalizePositiveInteger(raw.tableOrder),
    timerStartedAt: match.timerStartedAt ?? null,
    timerDurationSeconds: match.timerDurationSeconds ?? null
  };
}

async function writeMatches(competitionId: string, matches: Match[]) {
  const batch = writeBatch(db);

  matches.forEach((match) => {
    batch.set(doc(db, "competitions", competitionId, "matches", match.id), {
      ...toFirestoreMatchPayload(match),
      createdAt: serverTimestamp()
    });
  });

  await batch.commit();
}

async function loadNormalizedTeams(teamIds: string[]): Promise<Team[]> {
  const snapshot = await getDocs(query(teamsRef, orderBy("name")));
  const allTeams = snapshot.docs.map((item) => normalizeTeamData(item.id, item.data() as Team));
  const selectedTeamIds = new Set(teamIds);

  return allTeams.filter((team) => selectedTeamIds.has(team.id));
}

async function loadEligibleCompetitionTeams(competitionId: string): Promise<Team[]> {
  const snapshot = await getDocs(query(teamsRef, orderBy("name")));
  const allTeams = snapshot.docs.map((item) => normalizeTeamData(item.id, item.data() as Team));
  return getEligibleTournamentTeams(allTeams, competitionId);
}

function hydrateQualifiedKnockout(matches: Match[], teams: Team[], settings: TournamentSettings): Match[] {
  if (settings.format !== "groups" || !hasCompletedGroupStage(matches, settings) || !hasCompletedShotoutPhase(teams, matches, settings)) {
    return matches;
  }

  const qualifiedSeeds = getQualifiedTeamSeeds(teams, matches, settings);
  const seededMatches = applyQualifiedTeamSeedsToKnockout(matches, qualifiedSeeds);
  return resolveKnockoutAdvancement(seededMatches);
}

export function prepareMatchesAfterTournamentStart(
  matches: Match[],
  settings: TournamentSettings
): Match[] {
  if (!settings.tournamentStartedAt) {
    return matches;
  }

  return assignMatchesToTables(matches, settings.tableCount, {
    preserveAssigned: true
  });
}

export function prepareFinalStageMatches(
  matches: Match[],
  teams: Team[],
  settings: TournamentSettings
): Match[] {
  return assignMatchesToTables(
    hydrateQualifiedKnockout(matches, teams, settings),
    settings.tableCount,
    { preserveAssigned: true }
  );
}

export function subscribeMainSettings(onValue: (settings: MainSettings) => void) {
  return onSnapshot(mainSettingsRef, (snapshot) => {
    if (!snapshot.exists()) {
      onValue({ activeCompetitionId: null });
      return;
    }

    const settings = snapshot.data() as MainSettings;
    onValue({ activeCompetitionId: settings.activeCompetitionId ?? null });
  });
}

export function subscribeCompetitions(onValue: (competitions: TournamentSettings[]) => void) {
  return onSnapshot(query(competitionsRef, orderBy("competitionStartAt", "desc")), (snapshot) => {
    onValue(snapshot.docs.map((item) => normalizeCompetitionData(item.id, item.data() as TournamentSettings)));
  });
}

export function subscribeHallOfFame(onValue: (snapshots: HallOfFameSnapshot[]) => void) {
  return onSnapshot(query(hallOfFameRef, orderBy("editionNumber", "desc")), (snapshot) => {
    onValue(snapshot.docs.map((item) => normalizeHallOfFameSnapshot(item.id, item.data() as HallOfFameSnapshot)));
  });
}

export function subscribeCompetition(competitionId: string | null, onValue: (competition: TournamentSettings | null) => void) {
  if (!competitionId) {
    onValue(null);
    return () => undefined;
  }

  return onSnapshot(competitionRef(competitionId), (snapshot) => {
    if (!snapshot.exists()) {
      onValue(null);
      return;
    }

    onValue(normalizeCompetitionData(snapshot.id, snapshot.data() as TournamentSettings));
  });
}

export function subscribePlayers(onValue: (players: Player[]) => void) {
  return onSnapshot(query(playersRef, orderBy("sortName")), (snapshot) => {
    onValue(snapshot.docs.map((item) => normalizePlayerData(item.id, item.data() as Player)));
  });
}

export function subscribeTeams(onValue: (teams: Team[]) => void) {
  return onSnapshot(query(teamsRef, orderBy("name")), (snapshot) => {
    onValue(snapshot.docs.map((item) => normalizeTeamData(item.id, item.data() as Team)));
  });
}

export function subscribeMatches(competitionId: string | null, onValue: (matches: Match[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }

  return onSnapshot(competitionMatchesRef(competitionId), (snapshot) => {
    const normalizedMatches = snapshot.docs
      .map((item) => normalizeSubscribedMatch(item.id, item.data()))
      .sort((left, right) => {
        if (left.stage !== right.stage) {
          return getMatchStageSortOrder(left.stage) - getMatchStageSortOrder(right.stage);
        }

        if (left.roundOrder !== right.roundOrder) {
          return left.roundOrder - right.roundOrder;
        }

        if (left.pairOrder !== right.pairOrder) {
          return left.pairOrder - right.pairOrder;
        }

        return left.leg - right.leg;
      });

    onValue(normalizedMatches);
  });
}

export function subscribeFantasyTeams(competitionId: string | null, onValue: (rosters: FantasyRoster[]) => void) {
  if (!competitionId) {
    onValue([]);
    return () => undefined;
  }

  return onSnapshot(query(competitionFantasyTeamsRef(competitionId), orderBy("displayName")), (snapshot) => {
    onValue(snapshot.docs.map((item) => normalizeFantasyRoster(item.data() as FantasyRoster)));
  });
}

export function subscribeUsers(onValue: (users: AppUser[]) => void) {
  return onSnapshot(usersRef, (snapshot) => {
    const normalizedUsers = snapshot.docs
      .map((item) => {
        const appUser = item.data() as Partial<AppUser>;
        return {
          uid: appUser.uid ?? item.id,
          email: normalizeText(appUser.email),
          displayName: normalizeText(appUser.displayName) || normalizeText(appUser.email) || "Giocatore",
          role: appUser.securityRole === "user"
            ? "player"
            : appUser.securityRole ?? appUser.role ?? "player",
          securityRole: appUser.securityRole
        } satisfies AppUser;
      })
      .sort((left, right) => {
        const leftLabel = normalizeText(left.displayName || left.email);
        const rightLabel = normalizeText(right.displayName || right.email);
        return leftLabel.localeCompare(rightLabel, "it");
      });

    onValue(normalizedUsers);
  });
}

export async function setActiveCompetition(competitionId: string) {
  await setDoc(
    mainSettingsRef,
    {
      activeCompetitionId: competitionId,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function saveCompetition(settings: TournamentSettings) {
  const normalizedSettings = {
    ...settings,
    teamsAdvancing: settings.format === "groups" ? 2 : settings.teamsAdvancing
  };

  await ensureCompetitionWindowAvailable(normalizedSettings);

  const targetRef = normalizedSettings.id ? competitionRef(normalizedSettings.id) : doc(competitionsRef);
  const eligibleTeams = normalizedSettings.competitionStage === "setup"
    ? await loadEligibleCompetitionTeams(targetRef.id)
    : null;
  const teamIds = eligibleTeams
    ? eligibleTeams.map((team) => team.id)
    : normalizeList(normalizedSettings.teamIds);
  const groupDrawAssignments = settings.groupDrawMode === "manual"
    ? sanitizeGroupDrawAssignments(teamIds, normalizedSettings.groupsCount, normalizedSettings.groupDrawAssignments)
    : {};

  await setDoc(
    targetRef,
    {
      ...normalizedSettings,
      id: targetRef.id,
      name: normalizeText(normalizedSettings.name),
      teamIds,
      groupDrawAssignments,
      fantasyLockAtTimestamp: normalizedSettings.fantasyLockAt
        ? Timestamp.fromDate(new Date(normalizedSettings.fantasyLockAt))
        : null,
      updatedAt: serverTimestamp(),
      createdAt: normalizedSettings.createdAt ?? serverTimestamp()
    },
    { merge: true }
  );

  await setActiveCompetition(targetRef.id);

  return targetRef.id;
}

export async function rolloverCompletedEdition(input: {
  competition: TournamentSettings;
  teams: Team[];
  matches: Match[];
  fantasyRanking: FantasyRankingRow[];
  currentEditionNumber: number;
  nextEditionNumber: number;
}) {
  const snapshot = buildHallOfFameSnapshot({
    competition: input.competition,
    editionNumber: input.currentEditionNumber,
    teams: input.teams,
    matches: input.matches,
    fantasyRanking: input.fantasyRanking
  });
  const nextDraft = buildNextEditionDraft(input.competition, input.nextEditionNumber);
  const snapshotRef = doc(hallOfFameRef, input.competition.id);
  const nextCompetitionRef = doc(competitionsRef, `edition-${input.nextEditionNumber}`);
  const [duplicateSnapshot, allTeamsSnapshot, allUsersSnapshot, allRequestsSnapshot] = await Promise.all([
    getDocs(query(competitionsRef, where("sourceCompetitionId", "==", input.competition.id))),
    getDocs(teamsRef),
    getDocs(usersRef),
    getDocs(collection(db, "teamJoinRequests"))
  ]);

  if (!duplicateSnapshot.empty) {
    throw new Error(`La ${input.nextEditionNumber}ª edizione è già stata creata da questa competizione.`);
  }

  const cleanup = buildEditionRolloverCleanup({
    competitionId: input.competition.id,
    competitionTeamIds: input.competition.teamIds,
    teams: allTeamsSnapshot.docs.map((item) => ({
      id: item.id,
      competitionId: item.data().competitionId
    })),
    users: allUsersSnapshot.docs.map((item) => ({
      uid: item.id,
      activeTeamId: item.data().activeTeamId
    })),
    requests: allRequestsSnapshot.docs.map((item) => ({
      id: item.id,
      competitionId: item.data().competitionId,
      status: item.data().status
    }))
  });
  const teamsById = new Map(allTeamsSnapshot.docs.map((item) => [item.id, item.data()]));

  await runTransaction(db, async (transaction) => {
    const [existingSnapshot, existingNextCompetition] = await Promise.all([
      transaction.get(snapshotRef),
      transaction.get(nextCompetitionRef)
    ]);

    if (existingSnapshot.exists()) {
      throw new Error("Questa edizione è già presente nella Hall of Fame.");
    }

    if (existingNextCompetition.exists()) {
      throw new Error(`Esiste già una competizione con identificativo edition-${input.nextEditionNumber}.`);
    }

    const {
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      ...nextCompetitionPayload
    } = nextDraft;

    transaction.set(snapshotRef, {
      ...snapshot,
      createdAt: serverTimestamp()
    });
    transaction.set(competitionRef(input.competition.id), {
      name: `${input.currentEditionNumber}ª edizione`,
      editionNumber: input.currentEditionNumber,
      archivedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    transaction.set(nextCompetitionRef, {
      ...nextCompetitionPayload,
      id: nextCompetitionRef.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    transaction.set(mainSettingsRef, {
      activeCompetitionId: nextCompetitionRef.id,
      updatedAt: serverTimestamp()
    }, { merge: true });

    cleanup.teamIds.forEach((teamId) => {
      const team = teamsById.get(teamId);
      if (!team) return;
      transaction.set(doc(teamsRef, teamId), {
        status: "archived",
        archivedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
      if (team.competitionId && team.name) {
        transaction.delete(doc(
          db,
          "competitions",
          team.competitionId,
          "teamNames",
          buildTeamNameReservationKey(team.name)
        ));
      }
    });
    cleanup.userIds.forEach((userId) => {
      transaction.set(doc(usersRef, userId), {
        activeTeamId: null,
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
    cleanup.requestIds.forEach((requestId) => {
      transaction.set(doc(db, "teamJoinRequests", requestId), {
        status: "expired",
        resolvedAt: serverTimestamp()
      }, { merge: true });
    });
  });

  return nextCompetitionRef.id;
}

export async function savePlayer(player: {
  id?: string;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  profileImageUrl?: string | null;
}) {
  const firstName = normalizeText(player.firstName);
  const lastName = normalizeText(player.lastName);
  const nickname = normalizeText(player.nickname);
  const targetRef = player.id ? doc(playersRef, player.id) : doc(playersRef);
  const payload: Record<string, unknown> = {
    firstName,
    lastName,
    nickname: nickname || null,
    profileImageUrl: normalizeText(player.profileImageUrl) || null,
    fullName: buildFullName(firstName, lastName),
    sortName: buildPlayerSortName(firstName, lastName),
    updatedAt: serverTimestamp()
  };

  if (!player.id) {
    payload.createdAt = serverTimestamp();
  }

  await setDoc(targetRef, payload, { merge: true });
}

export async function deletePlayer(playerId: string) {
  const teamsSnapshot = await getDocs(teamsRef);
  const usedByTeam = teamsSnapshot.docs.find((item) => {
    const team = normalizeTeamData(item.id, item.data() as Team);
    return team.playerIds.includes(playerId);
  });

  if (usedByTeam) {
    throw new Error("Non puoi eliminare un giocatore gi• assegnato a una squadra.");
  }

  await deleteDoc(doc(playersRef, playerId));
}

export async function updateUserRole(userId: string, role: UserRole) {
  await updateDoc(doc(db, "users", userId), {
    role,
    securityRole: role === "player" ? "user" : role,
    updatedAt: serverTimestamp()
  });
}

export async function saveGroupDrawAssignments(settings: TournamentSettings, assignments: Record<string, string>) {
  const validAssignments = Object.fromEntries(
    Object.entries(assignments).filter(([teamId]) => settings.teamIds.includes(teamId))
  );
  const groupDrawAssignments = settings.groupDrawMode === "manual"
    ? sanitizeGroupDrawAssignments(settings.teamIds, settings.groupsCount, validAssignments)
    : {};

  if (settings.groupDrawMode === "manual" && Object.keys(validAssignments).length !== Object.keys(groupDrawAssignments).length) {
    throw new Error("Assegnazione gironi non valida: controlla capienza dei gruppi e squadre selezionate.");
  }

  await updateDoc(competitionRef(settings.id), {
    groupDrawAssignments,
    updatedAt: serverTimestamp()
  });
}

export async function saveQualificationScore(competitionId: string, teamId: string, score: number) {
  if (!Number.isInteger(score) || score < 0 || score > 10) {
    throw new Error("Il punteggio qualificazione deve essere un intero da 0 a 10.");
  }

  await updateDoc(competitionRef(competitionId), {
    [`qualificationScores.${teamId}`]: score,
    updatedAt: serverTimestamp()
  });
}

export async function generateTournamentSchedule(settings: TournamentSettings) {
  const teams = await loadEligibleCompetitionTeams(settings.id);

  if (teams.length === 0) {
    throw new Error("Nessuna squadra completa e confermata. Verifica le quote in Iscrizioni.");
  }

  const teamIds = teams.map((team) => team.id);
  const groupDrawAssignments = settings.groupDrawMode === "manual"
    ? sanitizeGroupDrawAssignments(teamIds, settings.groupsCount, settings.groupDrawAssignments)
    : {};

  await clearMatches(settings.id);

  if (settings.format === "groups") {
    if (!hasCompleteQualifications(teams, settings.qualificationScores)) {
      throw new Error("Completa le qualificazioni iniziali delle 20 squadre prima di generare il calendario.");
    }
    const scheduled = generateChampionsLeagueMatches(teams, settings.qualificationScores);
    await writeMatches(settings.id, scheduled);
    await updateDoc(competitionRef(settings.id), {
      competitionStage: "groups",
      teamIds,
      finalStageGenerated: false,
      visibleKnockoutRound: null,
      groupDrawAssignments,
      ...buildTournamentStoppedPatch(),
      updatedAt: serverTimestamp()
    });
    return;
  }

  const knockout = assignMatchesToTables(
    resolveKnockoutAdvancement(generateKnockoutMatches(teams, settings.matchMode).matches),
    settings.tableCount
  );
  await writeMatches(settings.id, knockout);
  const firstRound = getKnockoutRoundOrders(knockout)[0] ?? null;
  await updateDoc(competitionRef(settings.id), {
    competitionStage: "knockout",
    teamIds,
    finalStageGenerated: true,
    visibleKnockoutRound: firstRound,
    ...buildTournamentStoppedPatch(),
    updatedAt: serverTimestamp()
  });
}

export async function generateFinalStage(settings: TournamentSettings, teams: Team[], matches: Match[]) {
  if (!hasCompletedGroupStage(matches, settings)) {
    throw new Error("Prima di generare la fase finale devi completare tutti i match dei gironi.");
  }

  if (!hasCompletedShotoutPhase(teams, matches, settings)) {
    throw new Error("Completa prima tutti gli shotout necessari per sbloccare la fase finale.");
  }

  const standings = computeGroupStandings(teams, matches, settings.qualificationScores);
  const hydratedMatches = [
    ...matches,
    ...generateChampionsKnockoutMatches(standings, teams)
  ];
  const knockoutRounds = getKnockoutRoundOrders(hydratedMatches);
  const firstKnockoutRound = knockoutRounds[0] ?? null;
  const nextSettings: TournamentSettings = {
    ...settings,
    competitionStage: "knockout",
    finalStageGenerated: true,
    visibleKnockoutRound: firstKnockoutRound
  };
  const activeMatchIdsByTable = selectActiveMatchesByTable(
    hydratedMatches,
    nextSettings,
    settings.activeMatchIdsByTable
  );
  const batch = writeBatch(db);

  hydratedMatches.forEach((match) => {
    batch.set(
      doc(db, "competitions", settings.id, "matches", match.id),
      {
        ...toFirestoreMatchPayload(match),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  });

  batch.update(competitionRef(settings.id), {
    competitionStage: "knockout",
    finalStageGenerated: true,
    visibleKnockoutRound: firstKnockoutRound,
    activeMatchIdsByTable,
    updatedAt: serverTimestamp()
  });

  await batch.commit();
}

export async function advanceCompetitionPhase(settings: TournamentSettings, matches: Match[]) {
  const knockoutRoundOrders = getKnockoutRoundOrders(matches);

  if (settings.competitionStage === "knockout") {
    const currentIndex = knockoutRoundOrders.indexOf(settings.visibleKnockoutRound ?? knockoutRoundOrders[0] ?? -1);
    const nextRoundOrder = currentIndex >= 0 ? knockoutRoundOrders[currentIndex + 1] ?? null : null;
    const nextSettings: TournamentSettings = {
      ...settings,
      competitionStage: nextRoundOrder ? "knockout" : "completed",
      visibleKnockoutRound: nextRoundOrder
    };
    const activeMatchIdsByTable = selectActiveMatchesByTable(
      matches,
      nextSettings,
      settings.activeMatchIdsByTable
    );
    const batch = writeBatch(db);

    Object.values(activeMatchIdsByTable).forEach((matchId) => {
      const match = matches.find((item) => item.id === matchId);
      if (!match) return;
      batch.set(doc(db, "competitions", settings.id, "matches", match.id), {
        tableNumber: match.tableNumber,
        tableOrder: match.tableOrder,
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
    batch.update(competitionRef(settings.id), {
      competitionStage: nextSettings.competitionStage,
      visibleKnockoutRound: nextRoundOrder,
      activeMatchIdsByTable,
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  }
}

export async function startShotoutTimer(competitionId: string, matchId: string) {
  await updateDoc(doc(db, "competitions", competitionId, "matches", matchId), {
    timerStartedAt: new Date().toISOString(),
    timerDurationSeconds: 60,
    updatedAt: serverTimestamp()
  });
}

export async function resetCompetitionProgress(competitionId: string) {
  const currentSettings = await loadCompetitionSettings(competitionId);
  const snapshot = await getDocs(competitionMatchesRef(competitionId));
  const currentMatches = snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Match, "id">) }));
  const resetMatches = resetCompetitionMatches(currentMatches, currentSettings);
  const firstKnockoutRound = getKnockoutRoundOrders(resetMatches)[0] ?? null;
  const nextStage = currentSettings.format === "groups" ? (resetMatches.some((match) => match.stage === "group") ? "groups" : "setup") : firstKnockoutRound ? "knockout" : "setup";

  const batch = writeBatch(db);

  resetMatches.forEach((match) => {
    batch.set(
      doc(db, "competitions", competitionId, "matches", match.id),
      {
        ...toFirestoreMatchPayload(match),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  });

  batch.update(competitionRef(competitionId), {
    competitionStage: nextStage,
    finalStageGenerated: currentSettings.format === "knockout",
    visibleKnockoutRound: nextStage === "knockout" ? firstKnockoutRound : null,
    ...buildTournamentStoppedPatch(),
    updatedAt: serverTimestamp()
  });

  await batch.commit();
}

export async function saveFantasyRoster(competitionId: string, roster: FantasyRoster) {
  await setDoc(
    doc(db, "competitions", competitionId, "fantasyTeams", roster.ownerId),
    {
      ...roster,
      displayName: normalizeText(roster.displayName),
      teamIds: normalizeList(roster.teamIds),
      updatedAt: serverTimestamp(),
      createdAt: roster.createdAt ?? serverTimestamp()
    },
    { merge: true }
  );
}

export async function deleteFantasyRoster(competitionId: string, userId: string) {
  await deleteDoc(doc(db, "competitions", competitionId, "fantasyTeams", userId));
}
