import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "firebase/firestore";
import { updatePassword, updateProfile } from "firebase/auth";
import { auth, db } from "../lib/firebase";
import type { ParticipationType } from "../types/auth";
import type { TeamMembership } from "../types/teams";

export async function changeParticipationType(participationType: ParticipationType) {
  const user = auth.currentUser;
  if (!user) throw new Error("Devi effettuare l'accesso.");
  const userRef = doc(db, "users", user.uid);
  const profileSnapshot = await getDoc(userRef);
  const profile = profileSnapshot.data();

  if (participationType === "viewer") {
    if (profile?.activeTeamId) {
      throw new Error("Devi uscire dalla squadra attiva prima di diventare Visitatore.");
    }
    const pending = await getDocs(query(
      collection(db, "teamJoinRequests"),
      where("requesterId", "==", user.uid),
      where("status", "==", "pending")
    ));
    if (!pending.empty) {
      throw new Error("Annulla prima la richiesta di ingresso pendente.");
    }
  }

  await Promise.all([
    updateDoc(userRef, { participationType, updatedAt: serverTimestamp() }),
    setDoc(doc(db, "publicProfiles", user.uid), {
      uid: user.uid,
      participationType,
      updatedAt: serverTimestamp()
    }, { merge: true })
  ]);
  return { ok: true as const };
}

export async function updateUserSettings(input: {
  username?: string;
  profileImageUrl?: string | null;
}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Devi effettuare l'accesso.");
  const profileSnapshot = await getDoc(doc(db, "users", user.uid));
  const profile = profileSnapshot.data();
  const username = input.username?.trim().replace(/\s+/g, " ");
  if (username !== undefined && (username.length < 3 || username.length > 32)) {
    throw new Error("Il nome utente deve contenere da 3 a 32 caratteri.");
  }

  await Promise.all([
    updateDoc(doc(db, "users", user.uid), {
      ...(username !== undefined ? {
        username,
        usernameNormalized: username.toLocaleLowerCase("it"),
        displayName: username
      } : {}),
      ...(input.profileImageUrl !== undefined ? { profileImageUrl: input.profileImageUrl } : {}),
      updatedAt: serverTimestamp()
    }),
    setDoc(doc(db, "publicProfiles", user.uid), {
      uid: user.uid,
      participationType: profile?.participationType ?? "viewer",
      ...(username !== undefined ? { username } : {}),
      ...(input.profileImageUrl !== undefined ? { profileImageUrl: input.profileImageUrl } : {}),
      updatedAt: serverTimestamp()
    }, { merge: true }),
    updateProfile(user, {
      ...(username !== undefined ? { displayName: username } : {}),
      ...(input.profileImageUrl !== undefined ? { photoURL: input.profileImageUrl } : {})
    })
  ]);
  return { ok: true as const };
}

export async function changeCurrentUserPassword(password: string) {
  if (!auth.currentUser) {
    throw new Error("Devi effettuare l'accesso.");
  }
  await updatePassword(auth.currentUser, password);
}

export function subscribeUserMemberships(userId: string, onValue: (memberships: TeamMembership[]) => void) {
  return onSnapshot(
    query(collection(db, "teamMemberships"), where("userId", "==", userId), orderBy("startedAt", "desc")),
    (snapshot) => onValue(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as TeamMembership)))
  );
}
