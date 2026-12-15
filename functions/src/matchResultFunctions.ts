import {
  FieldValue,
  getFirestore,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Transaction
} from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireProfile } from "./auth.js";
import { appError } from "./errors.js";
import {
  applyOfficialResultState,
  type PendingResultProposal,
  type ServerMatch,
  type ServerTeam,
  type ServerTournamentSettings
} from "./matchResultEngine.js";
import {
  getOpponentNotificationRecipients,
  normalizeRejectionReason,
  validateOfficialResultInput
} from "./matchResultRules.js";
import { selectServerActiveMatchesByTable } from "./tournamentTableEngine.js";

export interface ResultRequest {
  competitionId: string;
  matchId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
}

export interface ResolveResultRequest {
  competitionId: string;
  matchId: string;
  proposalId: string;
  rejectionReason: string | null;
}

export interface DirectResultRequest extends ResultRequest {
  correctionReason: string | null;
}

export function parseStartTournamentRequest(data: unknown) {
  const input = data && typeof data === "object" ? data as Record<string, unknown> : {};
  return { competitionId: requireId(input.competitionId) };
}

function requireId(value: unknown, appCode = "match/invalid-id"): string {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) {
    throw appError(appCode, "Identificativo non valido.", "invalid-argument");
  }
  return value;
}

function requireScore(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw appError("match/invalid-score", "Il punteggio deve essere un intero non negativo.", "invalid-argument");
  }
  return value as number;
}

function parseResultRequest(data: unknown): ResultRequest {
  const input = data && typeof data === "object"
    ? data as Record<string, unknown>
    : {};
  return {
    competitionId: requireId(input.competitionId),
    matchId: requireId(input.matchId),
    homeScore: requireScore(input.homeScore),
    awayScore: requireScore(input.awayScore),
    winnerTeamId: requireId(input.winnerTeamId, "match/invalid-winner")
  };
}

export function parseProposeResultRequest(data: unknown): ResultRequest {
  return parseResultRequest(data);
}

export function parseResolveResultRequest(
  data: unknown,
  requireReason = false
): ResolveResultRequest {
  const input = data && typeof data === "object"
    ? data as Record<string, unknown>
    : {};
  const rawReason = input.rejectionReason ?? input.reason;
  let rejectionReason: string | null = null;
  if (rawReason !== undefined && rawReason !== null) {
    if (typeof rawReason !== "string") {
      throw appError(
        "match/invalid-rejection-reason",
        "Inserisci una motivazione valida.",
        "invalid-argument"
      );
    }
    rejectionReason = normalizeRejectionReason(rawReason);
  }
  if (requireReason && !rejectionReason) {
    throw appError(
      "match/invalid-rejection-reason",
      "La motivazione deve contenere da 3 a 500 caratteri.",
      "invalid-argument"
    );
  }
  return {
    competitionId: requireId(input.competitionId),
    matchId: requireId(input.matchId),
    proposalId: requireId(input.proposalId),
    rejectionReason
  };
}

function normalizeOptionalReason(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw appError("match/invalid-correction-reason", "Motivazione non valida.", "invalid-argument");
  }
  const normalized = value.replace(/\p{Cf}/gu, "").trim().replace(/\s+/g, " ");
  if ([...normalized].length > 500) {
    throw appError("match/invalid-correction-reason", "Motivazione troppo lunga.", "invalid-argument");
  }
  return normalized || null;
}

export function parseDirectResultRequest(data: unknown): DirectResultRequest {
  const result = parseResultRequest(data);
  const input = data as Record<string, unknown>;
  return {
    ...result,
    correctionReason: normalizeOptionalReason(input.correctionReason)
  };
}

export function getTeamMemberIds(team: {
  memberIds?: unknown;
  playerIds?: unknown;
}): string[] {
  const source = Array.isArray(team.memberIds)
    ? team.memberIds
    : Array.isArray(team.playerIds)
      ? team.playerIds
      : [];
  return source.filter(
    (memberId): memberId is string =>
      typeof memberId === "string"
      && memberId.length > 0
      && memberId === memberId.trim()
  );
}

export function getActorTeamSide(
  userId: string,
  linkedLegacyPlayerId: string | null,
  homeMemberIds: readonly string[],
  awayMemberIds: readonly string[]
): "home" | "away" | null {
  const identities = [userId, linkedLegacyPlayerId].filter(
    (identity): identity is string => Boolean(identity)
  );
  const isHomeMember = identities.some((identity) => homeMemberIds.includes(identity));
  const isAwayMember = identities.some((identity) => awayMemberIds.includes(identity));
  if (isHomeMember === isAwayMember) return null;
  return isHomeMember ? "home" : "away";
}

export function getNextProposalAttempt(
  proposals: ReadonlyArray<{ attemptNumber?: unknown }>
): number {
  const maximum = proposals.reduce((current, proposal) => {
    const attempt = proposal.attemptNumber;
    return Number.isInteger(attempt) && (attempt as number) > current
      ? attempt as number
      : current;
  }, 0);
  return maximum + 1;
}

export function buildProposalId(matchId: string, attemptNumber: number): string {
  return `${matchId}_attempt_${attemptNumber}`;
}

export function buildNotificationId(proposalId: string, userId: string): string {
  return `${proposalId}_${userId}`;
}

type ProposalMatchIdentity = {
  competitionId: string;
  matchId: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
};

export function proposalMatchesCurrentMatch(
  proposal: ProposalMatchIdentity,
  current: ProposalMatchIdentity
): boolean {
  return proposal.competitionId === current.competitionId
    && proposal.matchId === current.matchId
    && proposal.homeTeamId === current.homeTeamId
    && proposal.awayTeamId === current.awayTeamId;
}

type ProposalCreationInput = {
  competitionId: string;
  match: {
    id: string;
    stage: string;
    status: string;
    winnerTeamId: string | null | undefined;
    homeTeamId: string | null | undefined;
    awayTeamId: string | null | undefined;
  };
  userId: string;
  linkedLegacyPlayerId: string | null;
  homeMemberIds: readonly string[];
  awayMemberIds: readonly string[];
  proposals: ReadonlyArray<{
    attemptNumber?: unknown;
    status?: unknown;
  }>;
};

export function planProposalCreation(input: ProposalCreationInput): {
  attemptNumber: number;
  proposalId: string;
  proposerTeamId: string;
  notificationRecipientIds: string[];
} {
  const { match } = input;
  if (!match.homeTeamId || !match.awayTeamId) {
    throw appError("match/unassigned-team", "Le squadre della partita non sono assegnate.", "invalid-argument");
  }
  if (match.stage === "shotout") {
    throw appError("match/shotout-not-proposable", "Gli shotout non accettano proposte.", "invalid-argument");
  }
  if (match.status === "completed" || Boolean(match.winnerTeamId)) {
    throw appError("match/already-official", "La partita ha già un risultato ufficiale.", "invalid-argument");
  }
  if (input.proposals.some((proposal) => proposal.status === "pending")) {
    throw appError(
      "match/proposal-already-pending",
      "Esiste già una proposta in attesa.",
      "invalid-argument"
    );
  }
  const side = getActorTeamSide(
    input.userId,
    input.linkedLegacyPlayerId,
    input.homeMemberIds,
    input.awayMemberIds
  );
  if (!side) {
    throw appError(
      "match/team-membership-required",
      "Devi appartenere a una delle squadre della partita.",
      "permission-denied"
    );
  }
  const attemptNumber = getNextProposalAttempt(input.proposals);
  const proposerTeamId = side === "home" ? match.homeTeamId : match.awayTeamId;
  return {
    attemptNumber,
    proposalId: buildProposalId(match.id, attemptNumber),
    proposerTeamId,
    notificationRecipientIds: getOpponentNotificationRecipients(
      proposerTeamId,
      { id: match.homeTeamId, memberIds: [...input.homeMemberIds] },
      { id: match.awayTeamId, memberIds: [...input.awayMemberIds] }
    )
  };
}

type ProposalResolutionInput = {
  competitionId: string;
  match: {
    id: string;
    status: string;
    winnerTeamId: string | null | undefined;
    activeResultProposalId?: string | null;
    homeTeamId: string | null | undefined;
    awayTeamId: string | null | undefined;
  };
  proposal: {
    id: string;
    competitionId: string;
    matchId: string;
    homeTeamId: string | null;
    awayTeamId: string | null;
    proposerTeamId: string;
    status: string;
    notificationRecipientIds?: unknown;
  };
  userId: string;
  linkedLegacyPlayerId: string | null;
  homeMemberIds: readonly string[];
  awayMemberIds: readonly string[];
};

function normalizedRecipientIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(
    (recipientId): recipientId is string =>
      typeof recipientId === "string"
      && recipientId.length > 0
      && recipientId === recipientId.trim()
  ))];
}

export function planProposalResolution(input: ProposalResolutionInput): {
  resolvingTeamId: string;
  notificationRecipientIds: string[];
} {
  const { match, proposal } = input;
  if (!match.homeTeamId || !match.awayTeamId) {
    throw appError("match/unassigned-team", "Le squadre della partita non sono assegnate.", "invalid-argument");
  }
  if (!proposalMatchesCurrentMatch(proposal, {
    competitionId: input.competitionId,
    matchId: match.id,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId
  })) {
    throw appError(
      "match/stale-proposal",
      "La proposta non appartiene più alla configurazione corrente della partita.",
      "failed-precondition"
    );
  }
  if (
    match.activeResultProposalId !== proposal.id
    || proposal.status !== "pending"
  ) {
    throw appError("match/proposal-resolved", "La proposta è già stata risolta.", "failed-precondition");
  }
  if (match.status === "completed" || Boolean(match.winnerTeamId)) {
    throw appError("match/already-official", "La partita ha già un risultato ufficiale.", "failed-precondition");
  }
  const side = getActorTeamSide(
    input.userId,
    input.linkedLegacyPlayerId,
    input.homeMemberIds,
    input.awayMemberIds
  );
  const resolvingTeamId = side === "home" ? match.homeTeamId : side === "away" ? match.awayTeamId : null;
  if (!resolvingTeamId || resolvingTeamId === proposal.proposerTeamId) {
    throw appError(
      "match/opponent-required",
      "Solo un giocatore della squadra avversaria può risolvere la proposta.",
      "permission-denied"
    );
  }
  return {
    resolvingTeamId,
    notificationRecipientIds: normalizedRecipientIds(proposal.notificationRecipientIds)
  };
}

export function requireDirectResultRole(profile: {
  securityRole?: unknown;
  role?: unknown;
}): "admin" | "marker" {
  const role = profile.securityRole ?? profile.role;
  if (role !== "admin" && role !== "marker") {
    throw appError(
      "match/score-role-required",
      "Non puoi inserire risultati.",
      "permission-denied"
    );
  }
  return role;
}

export function buildMatchResultWriteIntents(input: {
  competitionId: string;
  matchId: string;
  matchIds: readonly string[];
  writesCompetition: boolean;
  proposalId: string | null;
  notificationRecipientIds: readonly string[];
  historyId: string | null;
}): {
  matchPaths: string[];
  competitionPath: string | null;
  proposalPath: string | null;
  notificationPaths: string[];
  historyIntent: { operation: "create"; path: string } | null;
} {
  const matchBase = `competitions/${input.competitionId}/matches/${input.matchId}`;
  return {
    matchPaths: input.matchIds.map(
      (id) => `competitions/${input.competitionId}/matches/${id}`
    ),
    competitionPath: input.writesCompetition
      ? `competitions/${input.competitionId}`
      : null,
    proposalPath: input.proposalId
      ? `${matchBase}/resultProposals/${input.proposalId}`
      : null,
    notificationPaths: input.proposalId
      ? input.notificationRecipientIds.map(
          (recipientId) =>
            `users/${recipientId}/notifications/${buildNotificationId(input.proposalId!, recipientId)}`
        )
      : [],
    historyIntent: input.historyId
      ? {
          operation: "create",
          path: `${matchBase}/resultHistory/${input.historyId}`
        }
      : null
  };
}

type TeamData = DocumentData & {
  id?: string;
  name?: string;
  groupId?: string | null;
  memberIds?: unknown;
  playerIds?: unknown;
  status?: string;
  competitionId?: string;
};

type ProposalData = PendingResultProposal & {
  competitionId: string;
  matchId: string;
  attemptNumber: number;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  proposerDisplayName?: string;
  notificationRecipientIds?: string[];
};

function dataOrNotFound(
  snapshot: DocumentSnapshot,
  code: string,
  message: string
): DocumentData {
  if (!snapshot.exists) throw appError(code, message, "not-found");
  return snapshot.data()!;
}

export function normalizeCompletedAt(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === "object"
    && value !== null
    && "toDate" in value
    && typeof value.toDate === "function"
  ) {
    return (value.toDate() as Date).toISOString();
  }
  return String(value);
}

function toServerMatch(snapshot: DocumentSnapshot): ServerMatch {
  const data = snapshot.data() ?? {};
  return {
    ...data,
    completedAt: normalizeCompletedAt(data.completedAt),
    tableNumber: Number.isInteger(data.tableNumber) ? data.tableNumber : null,
    tableOrder: Number.isInteger(data.tableOrder) ? data.tableOrder : null,
    id: snapshot.id
  } as ServerMatch;
}

function toServerSettings(data: DocumentData): ServerTournamentSettings {
  return {
    ...data,
    tableCount: Number.isInteger(data.tableCount) && data.tableCount > 0 ? data.tableCount : 1,
    tournamentStartedAt: normalizeCompletedAt(data.tournamentStartedAt),
    activeMatchIdsByTable: data.activeMatchIdsByTable && typeof data.activeMatchIdsByTable === "object"
      ? data.activeMatchIdsByTable as Record<string, string>
      : {},
    qualificationScores: data.qualificationScores && typeof data.qualificationScores === "object"
      ? data.qualificationScores as Record<string, number>
      : {}
  } as ServerTournamentSettings;
}

function toServerTeam(snapshot: DocumentSnapshot): ServerTeam {
  const data = snapshot.data() as TeamData;
  return {
    id: snapshot.id,
    name: data.name ?? snapshot.id,
    groupId: data.groupId ?? null
  };
}

function withoutUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined)
  ) as T;
}

export function buildMatchPersistPayload(
  match: Record<string, unknown>,
  isTargetMatch: boolean,
  updatedAt: unknown
): Record<string, unknown> {
  return withoutUndefined({
    ...match,
    ...(isTargetMatch ? { updatedAt } : {})
  });
}

function assertValidOfficialResult(
  match: ServerMatch,
  input: Pick<ResultRequest, "homeScore" | "awayScore" | "winnerTeamId">
): void {
  if (!match.homeTeamId || !match.awayTeamId) {
    throw appError("match/unassigned-team", "Le squadre della partita non sono assegnate.");
  }
  const validationError = validateOfficialResultInput({
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    ...input
  });
  if (validationError) {
    throw appError(validationError, "Il risultato non è valido.", "invalid-argument");
  }
}

function assertActiveTeam(team: TeamData, competitionId: string, competition: DocumentData): void {
  if (team.status === "archived" || team.status === "excluded") {
    throw appError("match/team-inactive", "La squadra non è attiva nella competizione.");
  }
  if (typeof team.competitionId === "string" && team.competitionId !== competitionId) {
    throw appError("match/team-inactive", "La squadra non appartiene alla competizione.");
  }
  if (
    Array.isArray(competition.teamIds)
    && competition.teamIds.length > 0
    && !competition.teamIds.includes(team.id)
  ) {
    throw appError("match/team-inactive", "La squadra non è attiva nella competizione.");
  }
}

function mapEngineError(error: unknown): never {
  if (error instanceof Error && error.message.startsWith("match/")) {
    const notFound = error.message === "match/not-found";
    throw appError(
      error.message,
      "Impossibile applicare il risultato.",
      notFound ? "not-found" : "failed-precondition"
    );
  }
  throw error;
}

function requireAdminRole(profile: DocumentData): void {
  const role = profile.securityRole === "user"
    ? profile.role
    : profile.securityRole ?? profile.role;
  if (role !== "admin") {
    throw appError("match/admin-required", "Operazione riservata agli admin.", "permission-denied");
  }
}

async function loadCompetitionTeams(
  transaction: Transaction,
  competition: DocumentData,
  homeTeamRef: DocumentReference,
  awayTeamRef: DocumentReference
): Promise<DocumentSnapshot[]> {
  const teamIds = Array.isArray(competition.teamIds)
    ? competition.teamIds.filter(
        (teamId: unknown): teamId is string =>
          typeof teamId === "string" && teamId.length > 0
      )
    : [];
  const refs = new Map<string, DocumentReference>([
    [homeTeamRef.path, homeTeamRef],
    [awayTeamRef.path, awayTeamRef]
  ]);
  const db = getFirestore();
  teamIds.forEach((teamId) => {
    const ref = db.doc(`teams/${teamId}`);
    refs.set(ref.path, ref);
  });
  return transaction.getAll(...refs.values());
}

function proposalFromData(proposalId: string, data: DocumentData): ProposalData {
  return {
    ...data,
    id: proposalId
  } as ProposalData;
}

function pendingProposalForEngine(proposal: ProposalData): PendingResultProposal {
  return {
    id: proposal.id,
    status: proposal.status,
    proposerUserId: proposal.proposerUserId,
    proposerTeamId: proposal.proposerTeamId
  };
}

async function readNotificationSnapshots(
  transaction: Transaction,
  competitionId: string,
  matchId: string,
  proposalId: string,
  recipientIds: readonly string[]
): Promise<DocumentSnapshot[]> {
  const db = getFirestore();
  const intents = buildMatchResultWriteIntents({
    competitionId,
    matchId,
    matchIds: [],
    writesCompetition: false,
    proposalId,
    notificationRecipientIds: recipientIds,
    historyId: null
  });
  if (intents.notificationPaths.length === 0) return [];
  return transaction.getAll(
    ...intents.notificationPaths.map((path) => db.doc(path))
  );
}

function resolveNotifications(
  transaction: Transaction,
  snapshots: DocumentSnapshot[]
): void {
  snapshots.filter((snapshot) => snapshot.exists).forEach((snapshot) => {
    transaction.set(snapshot.ref, {
      read: true,
      resolvedAt: FieldValue.serverTimestamp()
    }, { merge: true });
  });
}

function writeEngineOutput(
  transaction: Transaction,
  competitionId: string,
  matchId: string,
  output: ReturnType<typeof applyOfficialResultState>
): number {
  const db = getFirestore();
  let resultVersion = 0;
  const intents = buildMatchResultWriteIntents({
    competitionId,
    matchId,
    matchIds: output.matches.map((match) => match.id),
    writesCompetition: Boolean(output.competitionPatch),
    proposalId: null,
    notificationRecipientIds: [],
    historyId: output.historyEntry?.id ?? null
  });
  output.matches.forEach((match, index) => {
    const isTargetMatch = match.id === matchId;
    const payload = buildMatchPersistPayload(
      match as unknown as Record<string, unknown>,
      isTargetMatch,
      FieldValue.serverTimestamp()
    );
    if (isTargetMatch) {
      resultVersion = match.resultVersion ?? 0;
    }
    transaction.set(
      db.doc(intents.matchPaths[index]),
      payload,
      { merge: true }
    );
  });
  if (output.competitionPatch && intents.competitionPath) {
    transaction.set(db.doc(intents.competitionPath), {
      ...output.competitionPatch,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
  }
  if (output.historyEntry && intents.historyIntent) {
    transaction.create(
      db.doc(intents.historyIntent.path),
      withoutUndefined({
        ...output.historyEntry
      })
    );
  }
  return resultVersion;
}

export const startTournament = onCall({ region: "europe-west1" }, async (request) => {
  const input = parseStartTournamentRequest(request.data);
  const { profile } = await requireProfile(request);
  const startedAt = new Date().toISOString();
  const db = getFirestore();
  const competitionRef = db.doc(`competitions/${input.competitionId}`);
  const profileRef = db.doc(`users/${profile.uid}`);

  const activeMatchIdsByTable = await db.runTransaction(async (transaction) => {
    const [competitionSnapshot, matchesSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(competitionRef),
      transaction.get(competitionRef.collection("matches")),
      transaction.get(profileRef)
    ]);
    const competition = dataOrNotFound(competitionSnapshot, "competition/not-found", "Competizione non trovata.");
    requireAdminRole(dataOrNotFound(profileSnapshot, "profile/not-found", "Profilo non trovato."));
    if (matchesSnapshot.empty) throw appError("match/schedule-required", "Genera prima il calendario.");
    if (competition.tournamentStartedAt) throw appError("match/already-started", "Il torneo è già stato avviato.");

    const settings = {
      ...toServerSettings(competition),
      tournamentStartedAt: startedAt
    };
    const matches = matchesSnapshot.docs.map(toServerMatch);
    const active = selectServerActiveMatchesByTable(matches, settings, {});
    matches.forEach((match) => transaction.set(
      competitionRef.collection("matches").doc(match.id),
      buildMatchPersistPayload(match as unknown as Record<string, unknown>, false, FieldValue.serverTimestamp()),
      { merge: true }
    ));
    transaction.set(competitionRef, {
      tournamentStartedAt: startedAt,
      activeMatchIdsByTable: active,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    return active;
  });

  return { ok: true, activeMatchIdsByTable };
});

export const proposeMatchResult = onCall({ region: "europe-west1" }, async (request) => {
  const input = parseProposeResultRequest(request.data);
  const { uid, profile } = await requireProfile(request);
  const db = getFirestore();
  const competitionRef = db.doc(`competitions/${input.competitionId}`);
  const matchRef = competitionRef.collection("matches").doc(input.matchId);

  const proposalId = await db.runTransaction(async (transaction) => {
    const [competitionSnapshot, matchSnapshot, proposalsSnapshot] = await Promise.all([
      transaction.get(competitionRef),
      transaction.get(matchRef),
      transaction.get(matchRef.collection("resultProposals"))
    ]);
    const competition = dataOrNotFound(
      competitionSnapshot,
      "competition/not-found",
      "Competizione non trovata."
    );
    const settings = toServerSettings(competition);
    if (!Object.values(settings.activeMatchIdsByTable).includes(input.matchId)) {
      throw appError("match/not-live", "Puoi inserire il risultato solo mentre la partita è Live.");
    }
    const match = toServerMatch(matchSnapshot);
    if (!matchSnapshot.exists) {
      throw appError("match/not-found", "Partita non trovata.", "not-found");
    }
    if (!match.homeTeamId || !match.awayTeamId) {
      throw appError(
        "match/unassigned-team",
        "Le squadre della partita non sono assegnate.",
        "invalid-argument"
      );
    }
    const homeTeamRef = db.doc(`teams/${match.homeTeamId}`);
    const awayTeamRef = db.doc(`teams/${match.awayTeamId}`);
    const [homeTeamSnapshot, awayTeamSnapshot] = await transaction.getAll(
      homeTeamRef,
      awayTeamRef
    );
    const homeTeam = dataOrNotFound(homeTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    const awayTeam = dataOrNotFound(awayTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    homeTeam.id = homeTeamSnapshot.id;
    awayTeam.id = awayTeamSnapshot.id;
    assertActiveTeam(homeTeam, input.competitionId, competition);
    assertActiveTeam(awayTeam, input.competitionId, competition);

    const homeMemberIds = getTeamMemberIds(homeTeam);
    const awayMemberIds = getTeamMemberIds(awayTeam);
    const proposalPlan = planProposalCreation({
      competitionId: input.competitionId,
      match,
      userId: uid,
      linkedLegacyPlayerId: profile.linkedLegacyPlayerId,
      homeMemberIds,
      awayMemberIds,
      proposals: proposalsSnapshot.docs.map((snapshot) => snapshot.data())
    });
    assertValidOfficialResult(match, input);

    const {
      attemptNumber,
      proposalId: nextProposalId,
      proposerTeamId,
      notificationRecipientIds
    } = proposalPlan;
    const proposalRef = matchRef.collection("resultProposals").doc(nextProposalId);

    transaction.create(proposalRef, {
      id: nextProposalId,
      competitionId: input.competitionId,
      matchId: input.matchId,
      attemptNumber,
      status: "pending",
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      winnerTeamId: input.winnerTeamId,
      proposerUserId: uid,
      proposerTeamId,
      proposerDisplayName: profile.username,
      notificationRecipientIds,
      createdAt: FieldValue.serverTimestamp(),
      resolvedAt: null,
      resolvedByUserId: null,
      resolvedByTeamId: null,
      resolvedByDisplayName: null,
      rejectionReason: null,
      officialResultVersion: null
    });
    transaction.set(matchRef, {
      activeResultProposalId: nextProposalId,
      resultProposalStatus: "pending",
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    notificationRecipientIds.forEach((userId) => {
      const notificationId = buildNotificationId(nextProposalId, userId);
      transaction.create(db.doc(`users/${userId}/notifications/${notificationId}`), {
        id: notificationId,
        type: "match-result-proposal",
        competitionId: input.competitionId,
        matchId: input.matchId,
        proposalId: nextProposalId,
        title: "Nuovo risultato da approvare",
        message: `${profile.username} ha proposto un risultato per ${match.homeTeamName} - ${match.awayTeamName}.`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        resolvedAt: null
      });
    });
    return nextProposalId;
  });

  return { ok: true, proposalId };
});

export const approveMatchResult = onCall({ region: "europe-west1" }, async (request) => {
  const input = parseResolveResultRequest(request.data);
  const { profile } = await requireProfile(request);
  const completedAt = new Date().toISOString();
  const db = getFirestore();
  const competitionRef = db.doc(`competitions/${input.competitionId}`);
  const matchRef = competitionRef.collection("matches").doc(input.matchId);
  const proposalRef = matchRef.collection("resultProposals").doc(input.proposalId);

  const resultVersion = await db.runTransaction(async (transaction) => {
    const [competitionSnapshot, matchesSnapshot, matchSnapshot, proposalSnapshot] = await Promise.all([
      transaction.get(competitionRef),
      transaction.get(competitionRef.collection("matches")),
      transaction.get(matchRef),
      transaction.get(proposalRef)
    ]);
    const competition = dataOrNotFound(
      competitionSnapshot,
      "competition/not-found",
      "Competizione non trovata."
    );
    if (!matchSnapshot.exists) throw appError("match/not-found", "Partita non trovata.", "not-found");
    if (!proposalSnapshot.exists) {
      throw appError("match/proposal-not-found", "Proposta non trovata.", "not-found");
    }
    const match = toServerMatch(matchSnapshot);
    const proposal = proposalFromData(input.proposalId, proposalSnapshot.data()!);
    if (!match.homeTeamId || !match.awayTeamId) {
      throw appError("match/unassigned-team", "Le squadre non sono assegnate.", "invalid-argument");
    }
    const homeTeamRef = db.doc(`teams/${match.homeTeamId}`);
    const awayTeamRef = db.doc(`teams/${match.awayTeamId}`);
    const teamSnapshots = await loadCompetitionTeams(
      transaction,
      competition,
      homeTeamRef,
      awayTeamRef
    );
    const homeTeamSnapshot = teamSnapshots.find((snapshot) => snapshot.id === match.homeTeamId)!;
    const awayTeamSnapshot = teamSnapshots.find((snapshot) => snapshot.id === match.awayTeamId)!;
    const homeTeam = dataOrNotFound(homeTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    const awayTeam = dataOrNotFound(awayTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    homeTeam.id = homeTeamSnapshot.id;
    awayTeam.id = awayTeamSnapshot.id;
    const resolutionPlan = planProposalResolution({
      competitionId: input.competitionId,
      match,
      proposal,
      userId: profile.uid,
      linkedLegacyPlayerId: profile.linkedLegacyPlayerId,
      homeMemberIds: getTeamMemberIds(homeTeam),
      awayMemberIds: getTeamMemberIds(awayTeam)
    });
    const notificationSnapshots = await readNotificationSnapshots(
      transaction,
      input.competitionId,
      input.matchId,
      input.proposalId,
      resolutionPlan.notificationRecipientIds
    );

    let output: ReturnType<typeof applyOfficialResultState>;
    try {
      output = applyOfficialResultState({
        settings: toServerSettings(competition),
        matches: matchesSnapshot.docs.map(toServerMatch),
        teams: teamSnapshots.filter((snapshot) => snapshot.exists).map(toServerTeam),
        matchId: input.matchId,
        result: {
          homeScore: proposal.homeScore,
          awayScore: proposal.awayScore,
          winnerTeamId: proposal.winnerTeamId
        },
        actor: { userId: profile.uid },
        source: "player-approved",
        proposal: pendingProposalForEngine(proposal),
        completedAt
      });
    } catch (error) {
      mapEngineError(error);
    }
    const version = writeEngineOutput(transaction, input.competitionId, input.matchId, output);
    transaction.set(proposalRef, {
      ...output.proposalPatch,
      resolvedAt: FieldValue.serverTimestamp(),
      resolvedByUserId: profile.uid,
      resolvedByTeamId: resolutionPlan.resolvingTeamId,
      resolvedByDisplayName: profile.username,
      officialResultVersion: version
    }, { merge: true });
    resolveNotifications(transaction, notificationSnapshots);
    return version;
  });

  return { ok: true, resultVersion };
});

export const rejectMatchResult = onCall({ region: "europe-west1" }, async (request) => {
  const input = parseResolveResultRequest(request.data, true);
  const { profile } = await requireProfile(request);
  const db = getFirestore();
  const competitionRef = db.doc(`competitions/${input.competitionId}`);
  const matchRef = competitionRef.collection("matches").doc(input.matchId);
  const proposalRef = matchRef.collection("resultProposals").doc(input.proposalId);

  await db.runTransaction(async (transaction) => {
    const [competitionSnapshot, matchSnapshot, proposalSnapshot] = await Promise.all([
      transaction.get(competitionRef),
      transaction.get(matchRef),
      transaction.get(proposalRef)
    ]);
    dataOrNotFound(competitionSnapshot, "competition/not-found", "Competizione non trovata.");
    if (!matchSnapshot.exists) throw appError("match/not-found", "Partita non trovata.", "not-found");
    if (!proposalSnapshot.exists) {
      throw appError("match/proposal-not-found", "Proposta non trovata.", "not-found");
    }
    const match = toServerMatch(matchSnapshot);
    const proposal = proposalFromData(input.proposalId, proposalSnapshot.data()!);
    if (!match.homeTeamId || !match.awayTeamId) {
      throw appError("match/unassigned-team", "Le squadre non sono assegnate.", "invalid-argument");
    }
    const [homeTeamSnapshot, awayTeamSnapshot] = await transaction.getAll(
      db.doc(`teams/${match.homeTeamId}`),
      db.doc(`teams/${match.awayTeamId}`)
    );
    const homeTeam = dataOrNotFound(homeTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    const awayTeam = dataOrNotFound(awayTeamSnapshot, "team/not-found", "Squadra non trovata.") as TeamData;
    homeTeam.id = homeTeamSnapshot.id;
    awayTeam.id = awayTeamSnapshot.id;
    const resolutionPlan = planProposalResolution({
      competitionId: input.competitionId,
      match,
      proposal,
      userId: profile.uid,
      linkedLegacyPlayerId: profile.linkedLegacyPlayerId,
      homeMemberIds: getTeamMemberIds(homeTeam),
      awayMemberIds: getTeamMemberIds(awayTeam)
    });
    const notificationSnapshots = await readNotificationSnapshots(
      transaction,
      input.competitionId,
      input.matchId,
      input.proposalId,
      resolutionPlan.notificationRecipientIds
    );

    transaction.set(proposalRef, {
      status: "rejected",
      resolvedAt: FieldValue.serverTimestamp(),
      resolvedByUserId: profile.uid,
      resolvedByTeamId: resolutionPlan.resolvingTeamId,
      resolvedByDisplayName: profile.username,
      rejectionReason: input.rejectionReason
    }, { merge: true });
    transaction.set(matchRef, {
      activeResultProposalId: null,
      resultProposalStatus: "rejected",
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    resolveNotifications(transaction, notificationSnapshots);
  });

  return { ok: true };
});

export const saveOfficialMatchResult = onCall({ region: "europe-west1" }, async (request) => {
  const input = parseDirectResultRequest(request.data);
  const { profile } = await requireProfile(request);
  const completedAt = new Date().toISOString();
  const db = getFirestore();
  const competitionRef = db.doc(`competitions/${input.competitionId}`);
  const matchRef = competitionRef.collection("matches").doc(input.matchId);
  const profileRef = db.doc(`users/${profile.uid}`);

  const resultVersion = await db.runTransaction(async (transaction) => {
    const [competitionSnapshot, matchesSnapshot, matchSnapshot, freshProfileSnapshot] = await Promise.all([
      transaction.get(competitionRef),
      transaction.get(competitionRef.collection("matches")),
      transaction.get(matchRef),
      transaction.get(profileRef)
    ]);
    const competition = dataOrNotFound(
      competitionSnapshot,
      "competition/not-found",
      "Competizione non trovata."
    );
    const freshProfile = dataOrNotFound(
      freshProfileSnapshot,
      "profile/not-found",
      "Profilo non trovato."
    );
    const source = requireDirectResultRole(freshProfile);
    if (!matchSnapshot.exists) throw appError("match/not-found", "Partita non trovata.", "not-found");
    const match = toServerMatch(matchSnapshot);
    const homeTeamRef = match.homeTeamId ? db.doc(`teams/${match.homeTeamId}`) : null;
    const awayTeamRef = match.awayTeamId ? db.doc(`teams/${match.awayTeamId}`) : null;
    if (!homeTeamRef) throw appError("match/unassigned-team", "Squadra non assegnata.");
    const fallbackAwayRef = awayTeamRef ?? homeTeamRef;
    const teamSnapshots = await loadCompetitionTeams(
      transaction,
      competition,
      homeTeamRef,
      fallbackAwayRef
    );

    let proposal: ProposalData | null = null;
    let proposalRef: DocumentReference | null = null;
    let notificationSnapshots: DocumentSnapshot[] = [];
    if (match.activeResultProposalId) {
      proposalRef = matchRef.collection("resultProposals").doc(match.activeResultProposalId);
      const proposalSnapshot = await transaction.get(proposalRef);
      if (proposalSnapshot.exists && proposalSnapshot.data()?.status === "pending") {
        proposal = proposalFromData(proposalSnapshot.id, proposalSnapshot.data()!);
        notificationSnapshots = await readNotificationSnapshots(
          transaction,
          input.competitionId,
          input.matchId,
          proposal.id,
          normalizedRecipientIds(proposal.notificationRecipientIds)
        );
      }
    }

    let output: ReturnType<typeof applyOfficialResultState>;
    try {
      output = applyOfficialResultState({
        settings: toServerSettings(competition),
        matches: matchesSnapshot.docs.map(toServerMatch),
        teams: teamSnapshots.filter((snapshot) => snapshot.exists).map(toServerTeam),
        matchId: input.matchId,
        result: {
          homeScore: input.homeScore,
          awayScore: input.awayScore,
          winnerTeamId: input.winnerTeamId
        },
        actor: { userId: profile.uid },
        source,
        proposal: proposal ? pendingProposalForEngine(proposal) : null,
        completedAt,
        correctionReason: input.correctionReason
      });
    } catch (error) {
      mapEngineError(error);
    }
    const version = writeEngineOutput(transaction, input.competitionId, input.matchId, output);
    if (proposalRef && proposal && output.proposalPatch) {
      transaction.set(proposalRef, {
        ...output.proposalPatch,
        resolvedAt: FieldValue.serverTimestamp(),
        resolvedByUserId: profile.uid,
        resolvedByDisplayName: profile.username
      }, { merge: true });
      resolveNotifications(transaction, notificationSnapshots);
    }
    return version;
  });

  return { ok: true, resultVersion };
});
