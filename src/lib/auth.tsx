import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User
} from "firebase/auth";
import { doc, onSnapshot, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import type { AppUser } from "../types/domain";
import type { ParticipationType } from "../types/auth";
import {
  buildAuthProfileWrite,
  buildOnboardingProfileUpdates,
  deriveAuthCapabilities,
  getPostParticipationNavigation,
  runWithPostParticipationNavigation
} from "../domain/profiles/profileRules";
import { requestPasswordReset } from "../services/authService";

interface AuthContextValue {
  user: User | null;
  profile: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, username: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  completeOnboarding: (username: string, participationType: ParticipationType) => Promise<void>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const defaultCompetitionAdmins = new Set([
  "chiocchettiluca15@gmail.com",
  "alessandraabbatantuono97@gmail.com"
]);

function normalizeProfile(uid: string, raw: Partial<AppUser>): AppUser {
  const legacyRole = raw.role ?? "player";
  const securityRole = raw.securityRole ?? (legacyRole === "player" ? "user" : legacyRole);
  const username = raw.username || raw.displayName || raw.email || "Giocatore";

  return {
    ...raw,
    uid,
    email: raw.email ?? "",
    username,
    usernameNormalized: raw.usernameNormalized ?? username.trim().toLocaleLowerCase("it"),
    displayName: username,
    role: securityRole === "user" ? "player" : securityRole,
    securityRole,
    participationType: raw.participationType ?? null,
    profileImageUrl: raw.profileImageUrl ?? null,
    authProviders: raw.authProviders ?? [],
    canChangePassword: raw.canChangePassword ?? false,
    activeTeamId: raw.activeTeamId ?? null,
    linkedLegacyPlayerId: raw.linkedLegacyPlayerId ?? null,
    stats: raw.stats ?? { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
    onboardingCompleted: raw.onboardingCompleted ?? false
  };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const googleProvider = useMemo(() => new GoogleAuthProvider(), []);

  async function upsertUserProfile(nextUser: User, fallbackUsername?: string) {
    const userRef = doc(db, "users", nextUser.uid);
    const normalizedEmail = (nextUser.email ?? "").toLowerCase();
    const capabilities = deriveAuthCapabilities(
      nextUser.providerData.map((provider) => provider.providerId)
    );

    await runTransaction(db, async (transaction) => {
      const currentProfile = await transaction.get(userRef);
      const currentData = currentProfile.exists() ? (currentProfile.data() as Partial<AppUser>) : {};
      const legacyRole = defaultCompetitionAdmins.has(normalizedEmail)
        ? "admin"
        : currentData.role ?? "player";
      const securityRole = currentData.securityRole
        ?? (legacyRole === "player" ? "user" : legacyRole);
      const username =
        currentData.username
        || currentData.displayName
        || nextUser.displayName
        || fallbackUsername
        || nextUser.email
        || "Giocatore";
      const updates = buildAuthProfileWrite({
        profileExists: currentProfile.exists(),
        identity: {
          uid: nextUser.uid,
          email: nextUser.email ?? "",
          username,
          role: securityRole === "user" ? "player" : securityRole,
          securityRole,
          profileImageUrl: currentData.profileImageUrl ?? nextUser.photoURL ?? null,
          authProviders: capabilities.providers,
          canChangePassword: capabilities.canChangePassword
        }
      });

      transaction.set(userRef, {
        ...updates,
        ...(!currentProfile.exists() ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
  }

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      if (nextUser) {
        try {
          await upsertUserProfile(nextUser);
        } catch {
          // Authentication remains usable while Firestore reconnects.
        }
      } else {
        setProfile(null);
      }

      setLoading(false);
    });

    return unsubscribeAuth;
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    return onSnapshot(doc(db, "users", user.uid), (snapshot) => {
      if (snapshot.exists()) {
        setProfile(normalizeProfile(snapshot.id, snapshot.data() as Partial<AppUser>));
      }
    });
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      async signIn(email, password) {
        await signInWithEmailAndPassword(auth, email, password);
      },
      async signUp(email, password, username) {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(credential.user, { displayName: username });
        await upsertUserProfile(credential.user, username);
      },
      async signInWithGoogle() {
        const credential = await signInWithPopup(auth, googleProvider);
        await upsertUserProfile(credential.user);
      },
      async resetPassword(email) {
        await requestPasswordReset(email);
      },
      async completeOnboarding(username, participationType) {
        if (!user) {
          throw new Error("Devi effettuare l'accesso.");
        }

        const updates = buildOnboardingProfileUpdates({
          uid: user.uid,
          email: user.email ?? "",
          username,
          participationType
        });

        await runWithPostParticipationNavigation(
          sessionStorage,
          getPostParticipationNavigation(participationType),
          () => Promise.all([
            setDoc(doc(db, "users", user.uid), {
              ...updates.privateProfile,
              updatedAt: serverTimestamp()
            }, { merge: true }),
            setDoc(doc(db, "publicProfiles", user.uid), {
              ...updates.publicProfile,
              profileImageUrl: profile?.profileImageUrl ?? user.photoURL ?? null,
              stats: profile?.stats ?? { matchesWon: 0, cupsHit: 0, cupsDefended: 0 },
              updatedAt: serverTimestamp()
            }, { merge: true }),
            updateProfile(user, { displayName: updates.username })
          ])
        );
      },
      async logOut() {
        await signOut(auth);
      }
    }),
    [googleProvider, loading, profile, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
