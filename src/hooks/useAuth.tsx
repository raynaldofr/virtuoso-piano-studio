import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  InputMode,
  LessonProgressRecord,
  PracticeSessionRecord,
  SessionSummary,
  StageViewMode,
  UserProfile,
} from '../types/music';
import {
  SignInOutcome,
  auth,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutGoogle,
} from '../firebase/firebase';
import {
  computeUnlockedLevel,
  ensureUserProfile,
  saveSessionToFirestore,
  subscribeLessonProgress,
  subscribePracticeSessions,
  subscribeUserProfile,
  updateUserPreferences,
} from '../firebase/progressService';

const GUEST_STORAGE_KEY = 'virtuoso_piano_guest_v1';

interface StoredGuestState {
  active: boolean;
  displayName: string;
  xp: number;
  streakDays: number;
  lastPracticeDate: string;
  unlockedLevel: number;
  freeAccessMode: boolean;
  preferredViewMode: StageViewMode;
  preferredInputMode: InputMode;
  micSensitivity: number;
  progressMap: Record<string, LessonProgressRecord>;
  sessions: PracticeSessionRecord[];
  createdAt: string;
  updatedAt: string;
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetweenIso(a: string, b: string): number {
  if (!a || !b) return 999;
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 999;
  return Math.round((tb - ta) / (1000 * 60 * 60 * 24));
}

function createFreshGuestState(displayName: string): StoredGuestState {
  const now = new Date().toISOString();
  return {
    active: true,
    displayName: displayName.trim().slice(0, 40) || 'Tamu Pianis',
    xp: 0,
    streakDays: 0,
    lastPracticeDate: '',
    unlockedLevel: 1,
    freeAccessMode: false,
    preferredViewMode: 'hybrid',
    preferredInputMode: 'mic',
    micSensitivity: 1.0,
    progressMap: {},
    sessions: [],
    createdAt: now,
    updatedAt: now,
  };
}

function readStoredGuest(): StoredGuestState | null {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredGuestState;
    if (!parsed || !parsed.active) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredGuest(state: StoredGuestState | null): void {
  try {
    if (!state) {
      window.localStorage.removeItem(GUEST_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

interface AuthContextValue {
  firebaseReady: boolean;
  user: User | null;
  isGuest: boolean;
  guestName: string;
  authLoading: boolean;
  profile: UserProfile | null;
  progressMap: Record<string, LessonProgressRecord>;
  sessions: PracticeSessionRecord[];
  unlockedLevel: number;
  freeAccessMode: boolean;
  preferredViewMode: StageViewMode;
  preferredInputMode: InputMode;
  micSensitivity: number;
  signInBanner: { message: string; needsStandaloneBrowser?: boolean } | null;
  clearSignInBanner: () => void;
  loginWithGoogle: () => Promise<SignInOutcome>;
  loginAsGuest: (nickname?: string) => void;
  logout: () => Promise<void>;
  resetGuestData: () => void;
  recordCompletedSession: (
    summary: SessionSummary,
    options?: { forceGuestSave?: boolean }
  ) => Promise<{ savedToCloud: boolean; savedLocally: boolean }>;
  setPreference: (patch: {
    freeAccessMode?: boolean;
    preferredViewMode?: StageViewMode;
    preferredInputMode?: InputMode;
    micSensitivity?: number;
  }) => Promise<void>;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  openSetupGuide: () => void;
  setupGuideOpen: boolean;
  setSetupGuideOpen: (open: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [guestState, setGuestState] = useState<StoredGuestState | null>(() => readStoredGuest());
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);
  const [cloudProgressMap, setCloudProgressMap] = useState<Record<string, LessonProgressRecord>>(
    {}
  );
  const [cloudSessions, setCloudSessions] = useState<PracticeSessionRecord[]>([]);

  // Ephemeral preferences for visitors who haven't chosen Google or Guest yet
  const [localFreeAccess, setLocalFreeAccess] = useState<boolean>(false);
  const [localViewMode, setLocalViewMode] = useState<StageViewMode>('hybrid');
  const [localInputMode, setLocalInputMode] = useState<InputMode>('mic');
  const [localMicSensitivity, setLocalMicSensitivity] = useState<number>(1.0);

  const [signInBanner, setSignInBanner] = useState<{
    message: string;
    needsStandaloneBrowser?: boolean;
  } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [setupGuideOpen, setSetupGuideOpen] = useState<boolean>(false);

  const unsubsRef = useRef<Array<() => void>>([]);

  const cleanupSubscriptions = useCallback(() => {
    unsubsRef.current.forEach((fn) => fn());
    unsubsRef.current = [];
  }, []);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      cleanupSubscriptions();
      setUser(fbUser);

      if (!fbUser) {
        setCloudProfile(null);
        setCloudProgressMap({});
        setCloudSessions([]);
        setAuthLoading(false);
        return;
      }

      try {
        const ensured = await ensureUserProfile(fbUser);
        setCloudProfile(ensured);

        const u1 = subscribeUserProfile(fbUser.uid, (p) => {
          if (p) setCloudProfile(p);
        });
        const u2 = subscribeLessonProgress(fbUser.uid, (map) => {
          setCloudProgressMap(map);
        });
        const u3 = subscribePracticeSessions(fbUser.uid, (list) => {
          setCloudSessions(list);
        });
        unsubsRef.current = [u1, u2, u3];
      } catch (err) {
        console.error('Error initializing cloud user session:', err);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => {
      unsubAuth();
      cleanupSubscriptions();
    };
  }, [cleanupSubscriptions]);

  const loginWithGoogle = useCallback(async (): Promise<SignInOutcome> => {
    setSignInBanner(null);
    if (!isFirebaseConfigured) {
      setSetupGuideOpen(true);
      return {
        ok: false,
        errorMessage: 'Konfigurasi Firebase belum diisi. Ikuti panduan koneksi cepat di layar.',
      };
    }

    const res = await signInWithGoogle();
    if (!res.ok && res.errorMessage) {
      setSignInBanner({
        message: res.errorMessage,
        needsStandaloneBrowser: res.needsStandaloneBrowser,
      });
    }
    return res;
  }, []);

  const loginAsGuest = useCallback((nickname?: string) => {
    setSignInBanner(null);
    const existing = readStoredGuest();
    const nextName = nickname?.trim().slice(0, 40);
    const nextState: StoredGuestState = existing
      ? {
          ...existing,
          active: true,
          displayName: nextName || existing.displayName || 'Tamu Pianis',
          updatedAt: new Date().toISOString(),
        }
      : createFreshGuestState(nextName || 'Tamu Pianis');
    writeStoredGuest(nextState);
    setGuestState(nextState);
  }, []);

  const logout = useCallback(async () => {
    if (user) {
      cleanupSubscriptions();
      await signOutGoogle();
      setCloudProfile(null);
      setCloudProgressMap({});
      setCloudSessions([]);
    }
    if (guestState) {
      // Mark guest inactive while preserving stored data if they return as guest later, or clear active flag
      const inactive = { ...guestState, active: false };
      writeStoredGuest(inactive);
      setGuestState(null);
    }
  }, [cleanupSubscriptions, guestState, user]);

  const resetGuestData = useCallback(() => {
    if (!guestState) return;
    const fresh = createFreshGuestState(guestState.displayName);
    writeStoredGuest(fresh);
    setGuestState(fresh);
  }, [guestState]);

  const applyGuestSessionSave = useCallback(
    (baseGuest: StoredGuestState, summary: SessionSummary): StoredGuestState => {
      const nowIso = new Date().toISOString();
      const today = todayIsoDate();
      const prev = baseGuest.progressMap[summary.lesson.id];
      const passed = summary.accuracy >= 60;

      const updatedProgress: LessonProgressRecord = {
        ownerId: 'guest',
        lessonId: summary.lesson.id,
        levelNumber: summary.lesson.levelNumber,
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, Math.round(summary.accuracy)),
        bestScore: Math.max(prev?.bestScore ?? 0, Math.round(summary.score)),
        stars: Math.max(prev?.stars ?? 0, summary.stars),
        completed: Boolean(prev?.completed || passed),
        attempts: (prev?.attempts ?? 0) + 1,
        bestTempoPercent: Math.max(
          prev?.bestTempoPercent ?? 0,
          passed ? Math.round(summary.tempoPercent) : 0
        ),
        updatedAt: nowIso,
      };

      const nextProgressMap = {
        ...baseGuest.progressMap,
        [summary.lesson.id]: updatedProgress,
      };

      const sessionItem: PracticeSessionRecord = {
        id: `guest_${Date.now()}`,
        ownerId: 'guest',
        lessonId: summary.lesson.id,
        lessonTitle: summary.lesson.title,
        levelNumber: summary.lesson.levelNumber,
        accuracy: Math.round(summary.accuracy),
        score: Math.round(summary.score),
        stars: summary.stars,
        maxCombo: summary.maxCombo,
        tempoPercent: Math.round(summary.tempoPercent),
        inputMode: summary.inputMode,
        durationSec: Math.round(summary.durationSec),
        playedAt: nowIso,
      };

      const dayDiff = daysBetweenIso(baseGuest.lastPracticeDate, today);
      let nextStreak = baseGuest.streakDays || 0;
      if (dayDiff === 0) nextStreak = Math.max(1, nextStreak);
      else if (dayDiff === 1) nextStreak += 1;
      else nextStreak = 1;

      const nextUnlockedLevel = Math.max(
        baseGuest.unlockedLevel,
        computeUnlockedLevel(nextProgressMap)
      );

      const nextState: StoredGuestState = {
        ...baseGuest,
        active: true,
        xp: (baseGuest.xp || 0) + summary.xpEarned,
        streakDays: nextStreak,
        lastPracticeDate: today,
        unlockedLevel: nextUnlockedLevel,
        progressMap: nextProgressMap,
        sessions: [sessionItem, ...baseGuest.sessions].slice(0, 40),
        updatedAt: nowIso,
      };

      writeStoredGuest(nextState);
      setGuestState(nextState);
      return nextState;
    },
    []
  );

  /**
   * Saves a completed practice session:
   * - Signed in with Google -> authoritative Firestore write.
   * - Logged in as Guest (or forceGuestSave) -> persists cleanly in Guest device storage (no Gmail needed).
   * - Visitor choosing Google Save -> prompts Google Sign-In then writes to Firestore.
   */
  const recordCompletedSession = useCallback(
    async (
      summary: SessionSummary,
      options?: { forceGuestSave?: boolean }
    ): Promise<{ savedToCloud: boolean; savedLocally: boolean }> => {
      if (options?.forceGuestSave) {
        const base = guestState ?? readStoredGuest() ?? createFreshGuestState('Tamu Pianis');
        applyGuestSessionSave(base, summary);
        return { savedToCloud: false, savedLocally: true };
      }

      if (isFirebaseConfigured && auth && auth.currentUser) {
        const result = await saveSessionToFirestore(auth.currentUser, summary);
        setCloudProfile(result.updatedProfile);
        setCloudProgressMap((old) => ({
          ...old,
          [summary.lesson.id]: result.updatedProgress,
        }));
        return { savedToCloud: true, savedLocally: false };
      }

      if (!user && guestState?.active) {
        applyGuestSessionSave(guestState, summary);
        return { savedToCloud: false, savedLocally: true };
      }

      // Visitor clicked "Simpan dengan Google" directly
      if (isFirebaseConfigured && auth) {
        const outcome = await loginWithGoogle();
        if (!outcome.ok || !auth.currentUser) {
          return { savedToCloud: false, savedLocally: false };
        }
        const result = await saveSessionToFirestore(auth.currentUser, summary);
        setCloudProfile(result.updatedProfile);
        setCloudProgressMap((old) => ({
          ...old,
          [summary.lesson.id]: result.updatedProgress,
        }));
        return { savedToCloud: true, savedLocally: false };
      }

      return { savedToCloud: false, savedLocally: false };
    },
    [applyGuestSessionSave, guestState, loginWithGoogle, user]
  );

  const setPreference = useCallback(
    async (patch: {
      freeAccessMode?: boolean;
      preferredViewMode?: StageViewMode;
      preferredInputMode?: InputMode;
      micSensitivity?: number;
    }) => {
      if (patch.freeAccessMode !== undefined) setLocalFreeAccess(patch.freeAccessMode);
      if (patch.preferredViewMode !== undefined) setLocalViewMode(patch.preferredViewMode);
      if (patch.preferredInputMode !== undefined) setLocalInputMode(patch.preferredInputMode);
      if (patch.micSensitivity !== undefined) setLocalMicSensitivity(patch.micSensitivity);

      if (user && isFirebaseConfigured) {
        await updateUserPreferences(user, patch);
      } else if (!user && guestState?.active) {
        const updatedGuest: StoredGuestState = {
          ...guestState,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        writeStoredGuest(updatedGuest);
        setGuestState(updatedGuest);
      }
    },
    [guestState, user]
  );

  const isGuest = Boolean(!user && guestState?.active);

  const activeProfile: UserProfile | null = user
    ? cloudProfile
    : isGuest && guestState
      ? {
          uid: 'guest',
          displayName: guestState.displayName,
          email: '',
          photoURL: '',
          xp: guestState.xp,
          streakDays: guestState.streakDays,
          lastPracticeDate: guestState.lastPracticeDate,
          unlockedLevel: guestState.unlockedLevel,
          freeAccessMode: guestState.freeAccessMode,
          preferredViewMode: guestState.preferredViewMode,
          preferredInputMode: guestState.preferredInputMode,
          micSensitivity: guestState.micSensitivity,
          createdAt: guestState.createdAt,
          updatedAt: guestState.updatedAt,
        }
      : null;

  const activeProgressMap = user
    ? cloudProgressMap
    : isGuest && guestState
      ? guestState.progressMap
      : {};

  const activeSessions = user ? cloudSessions : isGuest && guestState ? guestState.sessions : [];

  const unlockedLevel = Math.max(
    activeProfile?.unlockedLevel ?? 1,
    computeUnlockedLevel(activeProgressMap)
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseReady: isFirebaseConfigured,
        user,
        isGuest,
        guestName: guestState?.displayName || 'Tamu Pianis',
        authLoading,
        profile: activeProfile,
        progressMap: activeProgressMap,
        sessions: activeSessions,
        unlockedLevel,
        freeAccessMode: activeProfile?.freeAccessMode ?? localFreeAccess,
        preferredViewMode: activeProfile?.preferredViewMode ?? localViewMode,
        preferredInputMode: activeProfile?.preferredInputMode ?? localInputMode,
        micSensitivity: activeProfile?.micSensitivity ?? localMicSensitivity,
        signInBanner,
        clearSignInBanner: () => setSignInBanner(null),
        loginWithGoogle,
        loginAsGuest,
        logout,
        resetGuestData,
        recordCompletedSession,
        setPreference,
        authModalOpen,
        setAuthModalOpen,
        openSetupGuide: () => setSetupGuideOpen(true),
        setupGuideOpen,
        setSetupGuideOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
