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

interface AuthContextValue {
  firebaseReady: boolean;
  user: User | null;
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
  logout: () => Promise<void>;
  recordCompletedSession: (summary: SessionSummary) => Promise<{ savedToCloud: boolean }>;
  setPreference: (patch: {
    freeAccessMode?: boolean;
    preferredViewMode?: StageViewMode;
    preferredInputMode?: InputMode;
    micSensitivity?: number;
  }) => Promise<void>;
  openSetupGuide: () => void;
  setupGuideOpen: boolean;
  setSetupGuideOpen: (open: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, LessonProgressRecord>>({});
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>([]);

  // In-memory UI preferences for visitors prior to Google Sign-In (never persisted to localStorage)
  const [localFreeAccess, setLocalFreeAccess] = useState<boolean>(false);
  const [localViewMode, setLocalViewMode] = useState<StageViewMode>('hybrid');
  const [localInputMode, setLocalInputMode] = useState<InputMode>('mic');
  const [localMicSensitivity, setLocalMicSensitivity] = useState<number>(1.0);
  const [signInBanner, setSignInBanner] = useState<{
    message: string;
    needsStandaloneBrowser?: boolean;
  } | null>(null);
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
        setProfile(null);
        setProgressMap({});
        setSessions([]);
        setAuthLoading(false);
        return;
      }

      try {
        const ensured = await ensureUserProfile(fbUser);
        setProfile(ensured);

        const u1 = subscribeUserProfile(fbUser.uid, (p) => {
          if (p) setProfile(p);
        });
        const u2 = subscribeLessonProgress(fbUser.uid, (map) => {
          setProgressMap(map);
        });
        const u3 = subscribePracticeSessions(fbUser.uid, (list) => {
          setSessions(list);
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

  const logout = useCallback(async () => {
    cleanupSubscriptions();
    await signOutGoogle();
    setProfile(null);
    setProgressMap({});
    setSessions([]);
  }, [cleanupSubscriptions]);

  /**
   * Deferred Sign-In on Save:
   * - If Firebase is configured and user is signed in -> reads authoritative Firestore docs & writes.
   * - If Firebase is configured and user is NOT signed in -> prompts signInWithPopup first,
   *   then runs authoritative saveSessionToFirestore using auth.currentUser.
   * - If Firebase is not configured yet -> updates in-session React memory only so the visitor can
   *   test the app cleanly without synthetic guest IDs or localStorage persistence.
   */
  const recordCompletedSession = useCallback(
    async (summary: SessionSummary): Promise<{ savedToCloud: boolean }> => {
      if (isFirebaseConfigured && auth) {
        let activeUser = auth.currentUser;
        if (!activeUser) {
          const outcome = await loginWithGoogle();
          if (!outcome.ok || !auth.currentUser) {
            return { savedToCloud: false };
          }
          activeUser = auth.currentUser;
        }

        const result = await saveSessionToFirestore(activeUser, summary);
        setProfile(result.updatedProfile);
        setProgressMap((old) => ({
          ...old,
          [summary.lesson.id]: result.updatedProgress,
        }));
        return { savedToCloud: true };
      }

      // Ephemeral in-memory session feedback when Firebase config has not been attached yet
      const nowIso = new Date().toISOString();
      const prev = progressMap[summary.lesson.id];
      const passed = summary.accuracy >= 60;
      const nextProgress: LessonProgressRecord = {
        ownerId: 'session',
        lessonId: summary.lesson.id,
        levelNumber: summary.lesson.levelNumber,
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, Math.round(summary.accuracy)),
        bestScore: Math.max(prev?.bestScore ?? 0, Math.round(summary.score)),
        stars: Math.max(prev?.stars ?? 0, summary.stars),
        completed: Boolean(prev?.completed || passed),
        attempts: (prev?.attempts ?? 0) + 1,
        bestTempoPercent: Math.max(
          prev?.bestTempoPercent ?? 0,
          passed ? Math.round(summary.tempoPercent) : prev?.bestTempoPercent ?? 0
        ),
        updatedAt: nowIso,
      };
      setProgressMap((old) => ({ ...old, [summary.lesson.id]: nextProgress }));
      setSessions((old) => [
        {
          ownerId: 'session',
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
        },
        ...old,
      ]);
      return { savedToCloud: false };
    },
    [loginWithGoogle, progressMap]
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
      }
    },
    [user]
  );

  const unlockedLevel = Math.max(
    profile?.unlockedLevel ?? 1,
    computeUnlockedLevel(progressMap)
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseReady: isFirebaseConfigured,
        user,
        authLoading,
        profile,
        progressMap,
        sessions,
        unlockedLevel,
        freeAccessMode: profile?.freeAccessMode ?? localFreeAccess,
        preferredViewMode: profile?.preferredViewMode ?? localViewMode,
        preferredInputMode: profile?.preferredInputMode ?? localInputMode,
        micSensitivity: profile?.micSensitivity ?? localMicSensitivity,
        signInBanner,
        clearSignInBanner: () => setSignInBanner(null),
        loginWithGoogle,
        logout,
        recordCompletedSession,
        setPreference,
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
