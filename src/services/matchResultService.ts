import {
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Unsubscribe
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type { Match } from "../types/domain";
import type {
  MatchNotification,
  MatchResultHistory,
  MatchResultProposal
} from "../types/matchResults";
import { callAppFunction } from "./callableService";

export type ProposeMatchResultInput = {
  competitionId: string;
  matchId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
};

export type ResolveMatchResultInput = {
  competitionId: string;
  matchId: string;
  proposalId: string;
};

export type RejectMatchResultInput = ResolveMatchResultInput & {
  rejectionReason: string;
};

export type SaveOfficialMatchResultInput = ProposeMatchResultInput & {
  correctionReason?: string | null;
};

export function proposeMatchResult(input: ProposeMatchResultInput) {
  return callAppFunction<
    ProposeMatchResultInput,
    { ok: true; proposalId: string }
  >("proposeMatchResult", input);
}

export function approveMatchResult(input: ResolveMatchResultInput) {
  return callAppFunction<
    ResolveMatchResultInput,
    { ok: true; resultVersion: number }
  >("approveMatchResult", input);
}

export function rejectMatchResult(input: RejectMatchResultInput) {
  return callAppFunction<RejectMatchResultInput, { ok: true }>(
    "rejectMatchResult",
    input
  );
}

export function saveOfficialMatchResult(input: SaveOfficialMatchResultInput) {
  return callAppFunction<
    SaveOfficialMatchResultInput,
    { ok: true; resultVersion: number }
  >("saveOfficialMatchResult", input);
}

export function startTournament(competitionId: string) {
  return callAppFunction<
    { competitionId: string },
    { ok: true; activeMatchIdsByTable: Record<string, string> }
  >("startTournament", { competitionId });
}

export function normalizeMatchResultTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === "object"
    && value !== null
    && "toDate" in value
    && typeof value.toDate === "function"
  ) {
    const date = value.toDate();
    return date instanceof Date ? date.toISOString() : null;
  }
  return null;
}

function normalizeProposal(id: string, raw: DocumentData): MatchResultProposal {
  return {
    ...raw,
    id,
    createdAt: normalizeMatchResultTimestamp(raw.createdAt) ?? "",
    resolvedAt: normalizeMatchResultTimestamp(raw.resolvedAt)
  } as MatchResultProposal;
}

function normalizeResultSnapshot(raw: unknown) {
  const value = raw && typeof raw === "object"
    ? raw as Record<string, unknown>
    : {};
  return {
    homeScore: typeof value.homeScore === "number" ? value.homeScore : null,
    awayScore: typeof value.awayScore === "number" ? value.awayScore : null,
    winnerTeamId: typeof value.winnerTeamId === "string"
      ? value.winnerTeamId
      : null,
    completedAt: normalizeMatchResultTimestamp(value.completedAt)
  };
}

function normalizeHistory(id: string, raw: DocumentData): MatchResultHistory {
  return {
    ...raw,
    id,
    previousResult: normalizeResultSnapshot(raw.previousResult),
    nextResult: normalizeResultSnapshot(raw.nextResult),
    changedAt: normalizeMatchResultTimestamp(raw.changedAt) ?? ""
  } as MatchResultHistory;
}

function normalizeNotification(
  id: string,
  raw: DocumentData
): MatchNotification {
  return {
    ...raw,
    id,
    createdAt: normalizeMatchResultTimestamp(raw.createdAt) ?? "",
    resolvedAt: normalizeMatchResultTimestamp(raw.resolvedAt)
  } as MatchNotification;
}

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id) => id.length > 0))];
}

function combineById<T extends { id: string }>(
  buckets: ReadonlyMap<string, readonly T[]>
): T[] {
  const combined = new Map<string, T>();
  buckets.forEach((items) => {
    items.forEach((item) => combined.set(item.id, item));
  });
  return [...combined.values()];
}

function subscribePerMatch<T extends { id: string }>(
  competitionId: string | null,
  matchIds: readonly string[],
  collectionName: "resultProposals" | "resultHistory",
  normalize: (id: string, raw: DocumentData) => T,
  onValue: (items: T[]) => void
): Unsubscribe {
  const relevantIds = uniqueIds(matchIds);
  if (!competitionId || relevantIds.length === 0) {
    onValue([]);
    return () => undefined;
  }

  const buckets = new Map<string, T[]>();
  relevantIds.forEach((matchId) => buckets.set(matchId, []));
  const emit = () => onValue(combineById(buckets));
  const unsubscribers = relevantIds.map((matchId) => onSnapshot(
    collection(
      db,
      "competitions",
      competitionId,
      "matches",
      matchId,
      collectionName
    ),
    (snapshot) => {
      buckets.set(
        matchId,
        snapshot.docs.map((item) => normalize(item.id, item.data()))
      );
      emit();
    }
  ));

  return () => {
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    buckets.clear();
  };
}

export function subscribeMatchResultProposals(
  competitionId: string | null,
  matchIds: readonly string[],
  onValue: (proposals: MatchResultProposal[]) => void
): Unsubscribe {
  return subscribePerMatch(
    competitionId,
    matchIds,
    "resultProposals",
    normalizeProposal,
    onValue
  );
}

export function subscribeMatchResultHistory(
  competitionId: string | null,
  matchIds: readonly string[],
  onValue: (history: MatchResultHistory[]) => void
): Unsubscribe {
  return subscribePerMatch(
    competitionId,
    matchIds,
    "resultHistory",
    normalizeHistory,
    onValue
  );
}

export function subscribeMatchNotifications(
  userId: string | null,
  competitionId: string | null,
  onValue: (notifications: MatchNotification[]) => void
): Unsubscribe {
  if (!userId || !competitionId) {
    onValue([]);
    return () => undefined;
  }

  return onSnapshot(
    query(
      collection(db, "users", userId, "notifications"),
      where("competitionId", "==", competitionId)
    ),
    (snapshot) => {
      const deduplicated = new Map<string, MatchNotification>();
      snapshot.docs.forEach((item) => {
        deduplicated.set(
          item.id,
          normalizeNotification(item.id, item.data())
        );
      });
      onValue([...deduplicated.values()]);
    }
  );
}

export type MyMatchResultData = {
  proposals: MatchResultProposal[];
  history: MatchResultHistory[];
  notifications: MatchNotification[];
};

export function subscribeMyMatchResultData(
  input: {
    competitionId: string | null;
    teamId: string | null;
    userId: string | null;
    matches: readonly Match[];
  },
  onValue: (data: MyMatchResultData) => void
): Unsubscribe {
  const { competitionId, teamId, userId } = input;
  if (!competitionId || !teamId || !userId) {
    onValue({ proposals: [], history: [], notifications: [] });
    return () => undefined;
  }

  const matchIds = input.matches
    .filter((match) => (
      Boolean(match.homeTeamId)
      && Boolean(match.awayTeamId)
      && (match.homeTeamId === teamId || match.awayTeamId === teamId)
    ))
    .map((match) => match.id);
  const state: MyMatchResultData = {
    proposals: [],
    history: [],
    notifications: []
  };
  const emit = () => onValue({
    proposals: [...state.proposals],
    history: [...state.history],
    notifications: [...state.notifications]
  });

  const unsubscribers = [
    subscribeMatchResultProposals(competitionId, matchIds, (proposals) => {
      state.proposals = proposals;
      emit();
    }),
    subscribeMatchResultHistory(competitionId, matchIds, (history) => {
      state.history = history;
      emit();
    }),
    subscribeMatchNotifications(userId, competitionId, (notifications) => {
      const relevantIds = new Set(matchIds);
      state.notifications = notifications.filter((item) => (
        relevantIds.has(item.matchId)
      ));
      emit();
    })
  ];

  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
