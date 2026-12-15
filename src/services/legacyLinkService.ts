import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where
} from "firebase/firestore";
import { db } from "../lib/firebase";
import type { Player } from "../types/domain";
import { callAppFunction } from "./callableService";

export interface LegacyLinkRequest {
  id: string;
  requesterUserId: string;
  requesterUsername: string;
  legacyPlayerId: string;
  legacyPlayerName: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reviewNote: string | null;
}

export function subscribeAvailableLegacyPlayers(onValue: (players: Player[]) => void) {
  return onSnapshot(query(collection(db, "players"), orderBy("sortName")), (snapshot) => {
    onValue(snapshot.docs
      .filter((item) => !item.data().linkedUserId)
      .map((item) => ({ id: item.id, ...item.data() } as Player)));
  });
}

export function subscribePendingLegacyLinks(onValue: (requests: LegacyLinkRequest[]) => void) {
  return onSnapshot(
    query(
      collection(db, "legacyPlayerLinkRequests"),
      where("status", "==", "pending"),
      orderBy("createdAt", "asc")
    ),
    (snapshot) => onValue(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as LegacyLinkRequest)))
  );
}

export const legacyLinkCommands = {
  request(legacyPlayerId: string) {
    return callAppFunction<{ legacyPlayerId: string }, { requestId: string }>(
      "requestLegacyPlayerLink",
      { legacyPlayerId }
    );
  },
  review(requestId: string, approve: boolean, reviewNote = "") {
    return callAppFunction<{ requestId: string; approve: boolean; reviewNote: string }, { ok: true }>(
      "reviewLegacyPlayerLink",
      { requestId, approve, reviewNote }
    );
  },
  correct(userId: string, legacyPlayerId: string | null) {
    return callAppFunction<{ userId: string; legacyPlayerId: string | null }, { ok: true }>(
      "correctLegacyPlayerLink",
      { userId, legacyPlayerId }
    );
  }
};
