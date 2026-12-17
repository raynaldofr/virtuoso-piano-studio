import { User } from 'firebase/auth';
import {
  Unsubscribe,
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getLessonsByLevel } from '../data/curriculum';
import {
  InputMode,
  LessonProgressRecord,
  PracticeSessionRecord,
  SessionSummary,
  StageViewMode,
  UserProfile,
} from '../types/music';
import { OperationType, db, handleFirestoreError } from './firebase';

function clampInt(val: number, min: number, max: number): number {
  const rounded = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, rounded));
}

function clampNum(val: number, min: number, max: number): number {
  const safe = Number.isFinite(val) ? val : min;
  return Math.max(min, Math.min(max, safe));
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

export function buildDefaultUserProfile(user: User): UserProfile {
  const now = new Date().toISOString();
  return {
    uid: user.uid,
    displayName: (user.displayName || 'Pianis Virtuoso').slice(0, 120),
    email: (user.email || '').slice(0, 160),
    photoURL: (user.photoURL || '').slice(0, 500),
    xp: 0,
    streakDays: 0,
    lastPracticeDate: '',
    unlockedLevel: 1,
    freeAccessMode: false,
    preferredViewMode: 'hybrid',
    preferredInputMode: 'mic',
    micSensitivity: 1.0,
    createdAt: now,
    updatedAt: now,
  };
}

const COL_USERS = 'pianoUsers';
const COL_PROGRESS = 'pianoLessonProgress';
const COL_SESSIONS = 'pianoPracticeSessions';

/** In-flight deduplication map so concurrent callers never race to create /pianoUsers/{uid} */
const ensureProfileInFlight = new Map<string, Promise<UserProfile>>();

/**
 * Atomically ensures the authenticated user has a profile document under /pianoUsers/{uid}.
 * Uses a per-UID in-flight promise cache and Firestore transaction so concurrent
 * onAuthStateChanged + Deferred Sign-In + preference updates never conflict on createdAt.
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  if (!db) return buildDefaultUserProfile(user);

  const existingPromise = ensureProfileInFlight.get(user.uid);
  if (existingPromise) return existingPromise;

  const firestore = db;
  const path = `${COL_USERS}/${user.uid}`;
  const ref = doc(firestore, COL_USERS, user.uid);

  const task = (async (): Promise<UserProfile> => {
    try {
      return await runTransaction(firestore, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          return snap.data() as UserProfile;
        }
        const fresh = buildDefaultUserProfile(user);
        tx.set(ref, fresh);
        return fresh;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      ensureProfileInFlight.delete(user.uid);
    }
  })();

  ensureProfileInFlight.set(user.uid, task);
  return task;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `${COL_USERS}/${uid}`;
  const ref = doc(db, COL_USERS, uid);

  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeLessonProgress(
  uid: string,
  onData: (records: Record<string, LessonProgressRecord>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = COL_PROGRESS;
  const q = query(collection(db, COL_PROGRESS), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, LessonProgressRecord> = {};
      snap.forEach((docSnap) => {
        const data = docSnap.data() as LessonProgressRecord;
        map[data.lessonId] = { ...data, id: docSnap.id };
      });
      onData(map);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribePracticeSessions(
  uid: string,
  onData: (sessions: PracticeSessionRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = COL_SESSIONS;
  const q = query(
    collection(db, COL_SESSIONS),
    where('ownerId', '==', uid),
    limit(40)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: PracticeSessionRecord[] = [];
      snap.forEach((docSnap) => {
        list.push({ ...(docSnap.data() as PracticeSessionRecord), id: docSnap.id });
      });
      list.sort((a, b) => (b.playedAt || '').localeCompare(a.playedAt || ''));
      onData(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function computeUnlockedLevel(
  progressMap: Record<string, LessonProgressRecord>
): number {
  let unlocked = 1;
  for (let lvl = 1; lvl <= 5; lvl++) {
    const levelLessons = getLessonsByLevel(lvl);
    const completedCount = levelLessons.filter((l) => progressMap[l.id]?.completed).length;
    if (completedCount >= 2) {
      unlocked = lvl + 1;
    } else {
      break;
    }
  }
  return clampInt(unlocked, 1, 6);
}

/**
 * Persists a completed lesson/song performance to Firestore using authoritative server reads
 * (safe even right after Deferred Sign-In before React state listeners hydrate):
 * 1. Atomically reads & upserts /pianoLessonProgress/{uid}_{lessonId}
 * 2. Appends /pianoPracticeSessions/{autoId}
 * 3. Reads authoritative /pianoUsers/{uid} and updates XP, daily streak, and unlockedLevel
 */
export async function saveSessionToFirestore(
  user: User,
  summary: SessionSummary
): Promise<{
  updatedProgress: LessonProgressRecord;
  updatedProfile: UserProfile;
  sessionRecord: PracticeSessionRecord;
}> {
  if (!db) {
    throw new Error('Firestore belum terkonfigurasi.');
  }

  const firestore = db;
  const nowIso = new Date().toISOString();
  const today = todayIsoDate();

  const accuracy = clampInt(summary.accuracy, 0, 100);
  const score = clampInt(summary.score, 0, 1000000);
  const stars = clampInt(summary.stars, 0, 3);
  const maxCombo = clampInt(summary.maxCombo, 0, 10000);
  const tempoPercent = clampInt(summary.tempoPercent, 40, 150);
  const durationSec = clampInt(summary.durationSec, 1, 14400);
  const xpDelta = clampInt(summary.xpEarned, 0, 500);
  const levelNumber = clampInt(summary.lesson.levelNumber, 1, 6);
  const passed = accuracy >= 60;

  // Ensure user profile exists atomically before updating
  await ensureUserProfile(user);

  // 1. Authoritative read-modify-write for /pianoLessonProgress/{uid}_{lessonId}
  const progressDocId = `${user.uid}_${summary.lesson.id}`;
  const progressPath = `${COL_PROGRESS}/${progressDocId}`;
  const progressRef = doc(firestore, COL_PROGRESS, progressDocId);

  let updatedProgress: LessonProgressRecord;
  try {
    updatedProgress = await runTransaction(firestore, async (tx) => {
      const existingSnap = await tx.get(progressRef);
      const prev = existingSnap.exists()
        ? (existingSnap.data() as LessonProgressRecord)
        : undefined;

      const nextRec: LessonProgressRecord = {
        ownerId: user.uid,
        lessonId: summary.lesson.id,
        levelNumber,
        bestAccuracy: clampInt(Math.max(prev?.bestAccuracy ?? 0, accuracy), 0, 100),
        bestScore: clampInt(Math.max(prev?.bestScore ?? 0, score), 0, 1000000),
        stars: clampInt(Math.max(prev?.stars ?? 0, stars), 0, 3),
        completed: Boolean(prev?.completed || passed),
        attempts: clampInt((prev?.attempts ?? 0) + 1, 1, 100000),
        bestTempoPercent: clampInt(
          Math.max(prev?.bestTempoPercent ?? 0, passed ? tempoPercent : 0),
          0,
          150
        ),
        updatedAt: nowIso,
      };

      tx.set(progressRef, nextRec);
      return nextRec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, progressPath);
  }

  // 2. Append immutable session history record
  const sessionRecord: PracticeSessionRecord = {
    ownerId: user.uid,
    lessonId: summary.lesson.id,
    lessonTitle: summary.lesson.title.slice(0, 140),
    levelNumber,
    accuracy,
    score,
    stars,
    maxCombo,
    tempoPercent,
    inputMode: summary.inputMode,
    durationSec,
    playedAt: nowIso,
  };

  try {
    await addDoc(collection(firestore, COL_SESSIONS), sessionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, COL_SESSIONS);
  }

  // 3. Authoritatively compute unlockedLevel across all user's pianoLessonProgress docs
  let mergedProgress: Record<string, LessonProgressRecord> = {
    [summary.lesson.id]: updatedProgress,
  };
  try {
    const allSnap = await getDocs(
      query(collection(firestore, COL_PROGRESS), where('ownerId', '==', user.uid))
    );
    const loaded: Record<string, LessonProgressRecord> = {};
    allSnap.forEach((docSnap) => {
      const data = docSnap.data() as LessonProgressRecord;
      loaded[data.lessonId] = data;
    });
    loaded[summary.lesson.id] = updatedProgress;
    mergedProgress = loaded;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_PROGRESS);
  }

  // 4. Authoritative transaction update on /pianoUsers/{uid} preserving createdAt & monotonicity
  const userPath = `${COL_USERS}/${user.uid}`;
  const userRef = doc(firestore, COL_USERS, user.uid);
  let updatedProfile: UserProfile;

  try {
    updatedProfile = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(userRef);
      const current = snap.exists()
        ? (snap.data() as UserProfile)
        : buildDefaultUserProfile(user);

      const nextUnlockedLevel = clampInt(
        Math.max(current.unlockedLevel, computeUnlockedLevel(mergedProgress)),
        1,
        6
      );

      const dayDiff = daysBetweenIso(current.lastPracticeDate, today);
      let nextStreak = current.streakDays || 0;
      if (dayDiff === 0) {
        nextStreak = Math.max(1, nextStreak);
      } else if (dayDiff === 1) {
        nextStreak += 1;
      } else {
        nextStreak = 1;
      }
      nextStreak = clampInt(Math.min(nextStreak, (current.streakDays || 0) + 1), 0, 36500);

      const nextProfile: UserProfile = {
        ...current,
        uid: user.uid,
        displayName: (user.displayName || current.displayName || 'Pianis Virtuoso').slice(0, 120),
        email: (user.email || current.email || '').slice(0, 160),
        photoURL: (user.photoURL || current.photoURL || '').slice(0, 500),
        xp: clampInt((current.xp || 0) + xpDelta, current.xp || 0, 10000000),
        streakDays: nextStreak,
        lastPracticeDate: today,
        unlockedLevel: nextUnlockedLevel,
        updatedAt: nowIso,
      };

      tx.set(userRef, nextProfile);
      return nextProfile;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  return { updatedProgress, updatedProfile, sessionRecord };
}

/**
 * Updates only the user's mutable preference fields via updateDoc after guaranteeing
 * the /pianoUsers/{uid} profile document exists. Never overwrites createdAt, xp, or unlockedLevel.
 */
export async function updateUserPreferences(
  user: User,
  patch: Partial<{
    freeAccessMode: boolean;
    preferredViewMode: StageViewMode;
    preferredInputMode: InputMode;
    micSensitivity: number;
  }>
): Promise<void> {
  if (!db) return;

  await ensureUserProfile(user);

  const sanitized: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (patch.freeAccessMode !== undefined) {
    sanitized.freeAccessMode = Boolean(patch.freeAccessMode);
  }
  if (patch.preferredViewMode !== undefined) {
    sanitized.preferredViewMode = patch.preferredViewMode;
  }
  if (patch.preferredInputMode !== undefined) {
    sanitized.preferredInputMode = patch.preferredInputMode;
  }
  if (patch.micSensitivity !== undefined) {
    sanitized.micSensitivity = clampNum(patch.micSensitivity, 0.2, 2.0);
  }

  const path = `${COL_USERS}/${user.uid}`;
  try {
    await updateDoc(doc(db, COL_USERS, user.uid), sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
