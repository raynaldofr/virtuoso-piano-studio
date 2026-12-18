import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  ActivePinSession,
  AudienceMode,
  InputMode,
  LessonProgressRecord,
  PinAccountRecord,
  PinWorkspaceRecord,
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
import {
  PinLoginOutcome,
  PinRequestOutcome,
  isSuperAdminEmail,
  loginWithPinAccount,
  normalizeUsernameKey,
  savePinSessionToFirestore,
  submitPinAccountRequest,
  subscribePinWorkspace,
  updatePinWorkspacePreferences,
} from '../firebase/pinAuthService';
import { subscribeAdminPinAccounts } from '../firebase/adminService';

const GUEST_STORAGE_KEY = 'virtuoso_piano_guest_v1';
const PIN_SESSION_STORAGE_KEY = 'virtuoso_piano_pin_session_v1';
const AUDIENCE_MAP_STORAGE_KEY = 'virtuoso_piano_audience_map_v1';

function readAudienceMap(): Record<string, AudienceMode> {
  try {
    const raw = window.localStorage.getItem(AUDIENCE_MAP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, AudienceMode> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'kids' || v === 'adult') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeAudienceMap(map: Record<string, AudienceMode>): void {
  try {
    window.localStorage.setItem(AUDIENCE_MAP_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage failures
  }
}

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

function readStoredPinSession(): ActivePinSession | null {
  try {
    const raw = window.localStorage.getItem(PIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActivePinSession;
    if (!parsed || !parsed.authKey || !parsed.usernameKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredPinSession(session: ActivePinSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(PIN_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PIN_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

interface AuthContextValue {
  firebaseReady: boolean;
  user: User | null;
  pinSession: ActivePinSession | null;
  isPinUser: boolean;
  isSuperAdmin: boolean;
  pendingPinCount: number;
  adminPinAccounts: PinAccountRecord[];
  isGuest: boolean;
  guestName: string;
  authLoading: boolean;
  audienceMode: AudienceMode;
  setAudienceMode: (mode: AudienceMode) => void;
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
  loginWithGoogle: (preferredMode?: AudienceMode) => Promise<SignInOutcome>;
  registerPinAccount: (
    name: string,
    pin: string,
    preferredMode?: AudienceMode
  ) => Promise<PinRequestOutcome>;
  loginWithPin: (
    name: string,
    pin: string,
    preferredMode?: AudienceMode
  ) => Promise<PinLoginOutcome>;
  loginAsGuest: (nickname?: string, preferredMode?: AudienceMode) => void;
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
  const [pinSession, setPinSession] = useState<ActivePinSession | null>(() =>
    readStoredPinSession()
  );
  const [pinWorkspace, setPinWorkspace] = useState<PinWorkspaceRecord | null>(null);
  const [adminPinAccounts, setAdminPinAccounts] = useState<PinAccountRecord[]>([]);
  const [guestState, setGuestState] = useState<StoredGuestState | null>(() => readStoredGuest());
  const [audienceMap, setAudienceMap] = useState<Record<string, AudienceMode>>(() =>
    readAudienceMap()
  );
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);
  const [cloudProgressMap, setCloudProgressMap] = useState<Record<string, LessonProgressRecord>>(
    {}
  );
  const [cloudSessions, setCloudSessions] = useState<PracticeSessionRecord[]>([]);

  // Ephemeral preferences for visitors who haven't signed in yet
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
  const pinUnsubRef = useRef<(() => void) | null>(null);
  const adminUnsubRef = useRef<(() => void) | null>(null);

  const cleanupSubscriptions = useCallback(() => {
    unsubsRef.current.forEach((fn) => fn());
    unsubsRef.current = [];
  }, []);

  // 1. Firebase Google Auth listener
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

      // Google account takes priority over any stored PIN session
      writeStoredPinSession(null);
      setPinSession(null);
      setPinWorkspace(null);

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

  // 2. Super Admin real-time PIN account requests listener (for live badge count + AdminView)
  const isSuperAdmin = Boolean(user && user.emailVerified === true && isSuperAdminEmail(user.email));

  useEffect(() => {
    if (adminUnsubRef.current) {
      adminUnsubRef.current();
      adminUnsubRef.current = null;
    }

    if (!isSuperAdmin || !isFirebaseConfigured) {
      setAdminPinAccounts([]);
      return;
    }

    adminUnsubRef.current = subscribeAdminPinAccounts(
      (accounts) => setAdminPinAccounts(accounts),
      () => setAdminPinAccounts([])
    );

    return () => {
      if (adminUnsubRef.current) {
        adminUnsubRef.current();
        adminUnsubRef.current = null;
      }
    };
  }, [isSuperAdmin]);

  // 3. Approved PIN user real-time cloud workspace listener
  useEffect(() => {
    if (pinUnsubRef.current) {
      pinUnsubRef.current();
      pinUnsubRef.current = null;
    }

    if (user || !pinSession || !isFirebaseConfigured) {
      setPinWorkspace(null);
      return;
    }

    pinUnsubRef.current = subscribePinWorkspace(
      pinSession.authKey,
      (ws) => {
        setPinWorkspace(ws);
      },
      () => {
        // Access revoked (declined/disabled or PIN reset by Super Admin)
        writeStoredPinSession(null);
        setPinSession(null);
        setPinWorkspace(null);
        setSignInBanner({
          message:
            'Sesi akun PIN Anda telah berakhir karena akun dinonaktifkan atau PIN direset oleh Super Admin. Silakan login kembali.',
        });
      }
    );

    return () => {
      if (pinUnsubRef.current) {
        pinUnsubRef.current();
        pinUnsubRef.current = null;
      }
    };
  }, [pinSession, user]);

  const saveAccountAudience = useCallback((accountKey: string, mode: AudienceMode) => {
    setAudienceMap((prev) => {
      const next = { ...prev, [accountKey]: mode };
      writeAudienceMap(next);
      return next;
    });
  }, []);

  const loginWithGoogle = useCallback(
    async (preferredMode?: AudienceMode): Promise<SignInOutcome> => {
      setSignInBanner(null);
      if (!isFirebaseConfigured) {
        setSetupGuideOpen(true);
        return {
          ok: false,
          errorMessage: 'Konfigurasi Firebase belum diisi. Ikuti panduan koneksi cepat di layar.',
        };
      }

      const res = await signInWithGoogle();
      if (res.ok && auth?.currentUser && preferredMode) {
        saveAccountAudience(`gmail:${auth.currentUser.uid}`, preferredMode);
      }
      if (!res.ok && res.errorMessage) {
        setSignInBanner({
          message: res.errorMessage,
          needsStandaloneBrowser: res.needsStandaloneBrowser,
        });
      }
      return res;
    },
    [saveAccountAudience]
  );

  const registerPinAccount = useCallback(
    async (
      name: string,
      pin: string,
      preferredMode?: AudienceMode
    ): Promise<PinRequestOutcome> => {
      setSignInBanner(null);
      if (!isFirebaseConfigured) {
        return { ok: false, errorMessage: 'Database cloud belum terkonfigurasi.' };
      }
      const res = await submitPinAccountRequest(name, pin);
      if (res.ok && res.usernameKey && preferredMode) {
        saveAccountAudience(`pin:${res.usernameKey}`, preferredMode);
      }
      return res;
    },
    [saveAccountAudience]
  );

  const loginWithPin = useCallback(
    async (
      name: string,
      pin: string,
      preferredMode?: AudienceMode
    ): Promise<PinLoginOutcome> => {
      setSignInBanner(null);
      if (!isFirebaseConfigured) {
        return { ok: false, errorMessage: 'Database cloud belum terkonfigurasi.' };
      }

      const outcome = await loginWithPinAccount(name, pin);
      if (outcome.ok && outcome.session) {
        if (user) {
          cleanupSubscriptions();
          await signOutGoogle();
        }
        if (preferredMode) {
          saveAccountAudience(`pin:${outcome.session.usernameKey}`, preferredMode);
        }
        writeStoredPinSession(outcome.session);
        setPinSession(outcome.session);
      }
      return outcome;
    },
    [cleanupSubscriptions, saveAccountAudience, user]
  );

  const loginAsGuest = useCallback(
    (nickname?: string, preferredMode?: AudienceMode) => {
      setSignInBanner(null);
      writeStoredPinSession(null);
      setPinSession(null);
      setPinWorkspace(null);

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
      if (preferredMode) {
        const guestKey = `guest:${normalizeUsernameKey(nextState.displayName) || 'default'}`;
        saveAccountAudience(guestKey, preferredMode);
      }
      writeStoredGuest(nextState);
      setGuestState(nextState);
    },
    [saveAccountAudience]
  );

  const logout = useCallback(async () => {
    if (user) {
      cleanupSubscriptions();
      await signOutGoogle();
      setCloudProfile(null);
      setCloudProgressMap({});
      setCloudSessions([]);
    }
    if (pinSession) {
      if (pinUnsubRef.current) {
        pinUnsubRef.current();
        pinUnsubRef.current = null;
      }
      writeStoredPinSession(null);
      setPinSession(null);
      setPinWorkspace(null);
    }
    if (guestState) {
      const inactive = { ...guestState, active: false };
      writeStoredGuest(inactive);
      setGuestState(null);
    }
  }, [cleanupSubscriptions, guestState, pinSession, user]);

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
   * - Signed in with Google -> authoritative Firestore write (/pianoUsers + /pianoLessonProgress + /pianoPracticeSessions).
   * - Signed in with Approved Nama + PIN -> authoritative Firestore write (/pianoPinWorkspaces/{authKey}).
   * - Logged in as Guest (or forceGuestSave) -> persists cleanly in Guest device storage.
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

      if (isFirebaseConfigured && pinSession) {
        const updatedWs = await savePinSessionToFirestore(pinSession, summary);
        setPinWorkspace(updatedWs);
        return { savedToCloud: true, savedLocally: false };
      }

      if (!user && !pinSession && guestState?.active) {
        applyGuestSessionSave(guestState, summary);
        return { savedToCloud: false, savedLocally: true };
      }

      // Visitor clicked "Simpan Cloud" directly -> prompt Google Sign-In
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
    [applyGuestSessionSave, guestState, loginWithGoogle, pinSession, user]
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
      } else if (!user && pinSession && isFirebaseConfigured) {
        try {
          await updatePinWorkspacePreferences(pinSession.authKey, patch);
        } catch (err) {
          console.warn('Could not sync PIN preference:', err);
        }
      } else if (!user && !pinSession && guestState?.active) {
        const updatedGuest: StoredGuestState = {
          ...guestState,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        writeStoredGuest(updatedGuest);
        setGuestState(updatedGuest);
      }
    },
    [guestState, pinSession, user]
  );

  const isPinUser = Boolean(!user && pinSession);
  const isGuest = Boolean(!user && !pinSession && guestState?.active);
  const pendingPinCount = adminPinAccounts.filter((a) => a.status === 'pending').length;

  const activeProfile: UserProfile | null = user
    ? cloudProfile
    : isPinUser && pinSession
      ? {
          uid: pinSession.accountId,
          displayName: pinWorkspace?.displayName || pinSession.displayName,
          email: `@${pinSession.usernameKey}`,
          photoURL: '',
          xp: pinWorkspace?.xp ?? 0,
          streakDays: pinWorkspace?.streakDays ?? 0,
          lastPracticeDate: pinWorkspace?.lastPracticeDate ?? '',
          unlockedLevel: pinWorkspace?.unlockedLevel ?? 1,
          freeAccessMode: pinWorkspace?.freeAccessMode ?? localFreeAccess,
          preferredViewMode: pinWorkspace?.preferredViewMode ?? localViewMode,
          preferredInputMode: pinWorkspace?.preferredInputMode ?? localInputMode,
          micSensitivity: pinWorkspace?.micSensitivity ?? localMicSensitivity,
          createdAt: pinWorkspace?.createdAt ?? '',
          updatedAt: pinWorkspace?.updatedAt ?? '',
        }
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
    : isPinUser
      ? (pinWorkspace?.progressMap ?? {})
      : isGuest && guestState
        ? guestState.progressMap
        : {};

  const activeSessions = user
    ? cloudSessions
    : isPinUser
      ? (pinWorkspace?.recentSessions ?? [])
      : isGuest && guestState
        ? guestState.sessions
        : [];

  const unlockedLevel = computeUnlockedLevel(activeProgressMap);

  const activeAccountKey = user
    ? `gmail:${user.uid}`
    : isPinUser && pinSession
      ? `pin:${pinSession.usernameKey}`
      : isGuest && guestState
        ? `guest:${normalizeUsernameKey(guestState.displayName) || 'default'}`
        : 'visitor';

  const audienceMode: AudienceMode =
    audienceMap[activeAccountKey] ?? audienceMap.visitor ?? 'adult';

  const setAudienceMode = useCallback(
    (mode: AudienceMode) => {
      saveAccountAudience(activeAccountKey, mode);
    },
    [activeAccountKey, saveAccountAudience]
  );

  useEffect(() => {
    document.documentElement.dataset.theme = audienceMode;
  }, [audienceMode]);

  return (
    <AuthContext.Provider
      value={{
        firebaseReady: isFirebaseConfigured,
        user,
        pinSession,
        isPinUser,
        isSuperAdmin,
        pendingPinCount,
        adminPinAccounts,
        isGuest,
        guestName: guestState?.displayName || 'Tamu Pianis',
        authLoading,
        audienceMode,
        setAudienceMode,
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
        registerPinAccount,
        loginWithPin,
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
