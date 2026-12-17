import {
  Unsubscribe,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { computeUnlockedLevel } from './progressService';
import { db } from './firebase';
import {
  ActivePinSession,
  InputMode,
  LessonProgressRecord,
  PinAccountRecord,
  PinAuthRecord,
  PinAccountStatus,
  PinWorkspaceRecord,
  PracticeSessionRecord,
  SessionSummary,
  StageViewMode,
} from '../types/music';

export const SUPER_ADMIN_EMAIL = 'reimundoraynaldo@gmail.com';

export const COL_PIN_ACCOUNTS = 'pianoPinAccounts';
export const COL_PIN_AUTH = 'pianoPinAuth';
export const COL_PIN_WORKSPACES = 'pianoPinWorkspaces';

const PIN_PEPPER = 'virtuoso-piano-studio-pin-v1';

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL);
}

/**
 * Normalizes a human display name into a deterministic Firestore-safe username slug
 * (lowercase alphanumeric + underscores, 3..40 chars).
 * Example: "Budi Santoso" -> "budi_santoso"
 */
export function normalizeUsernameKey(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned;
}

export function validatePinRegistrationInput(
  rawName: string,
  pin: string
): { ok: true; displayName: string; usernameKey: string; pin: string } | { ok: false; error: string } {
  const displayName = rawName.trim().replace(/\s+/g, ' ');
  if (displayName.length < 3 || displayName.length > 60) {
    return { ok: false, error: 'Nama akun minimal 3 huruf dan maksimal 60 karakter.' };
  }

  const usernameKey = normalizeUsernameKey(displayName);
  if (usernameKey.length < 3) {
    return {
      ok: false,
      error: 'Nama akun harus mengandung minimal 3 huruf/angka (contoh: Budi Santoso).',
    };
  }

  const cleanPin = pin.trim();
  if (!/^[0-9]{4,6}$/.test(cleanPin)) {
    return { ok: false, error: 'PIN harus berupa 4 sampai 6 digit angka.' };
  }

  return { ok: true, displayName, usernameKey, pin: cleanPin };
}

/**
 * Derives a 64-character hex capability key using PBKDF2-HMAC-SHA256 (100,000 iterations)
 * from the normalized usernameKey and numeric PIN.
 * Raw PIN is NEVER stored or transmitted to Firestore.
 */
export async function derivePinAuthKey(usernameKey: string, pin: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(`${PIN_PEPPER}:${pin}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`${PIN_PEPPER}:salt:${usernameKey}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const bytes = new Uint8Array(derivedBits);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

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

export interface PinRequestOutcome {
  ok: boolean;
  displayName?: string;
  usernameKey?: string;
  errorMessage?: string;
}

/**
 * Submits a new Nama + PIN registration request in status = 'pending'.
 * Writes both /pianoPinAccounts/{usernameKey} and /pianoPinAuth/{authKey} atomically.
 * Account remains locked until Super Admin (reimundoraynaldo@gmail.com) approves it.
 */
export async function submitPinAccountRequest(
  rawName: string,
  pin: string
): Promise<PinRequestOutcome> {
  if (!db) {
    return { ok: false, errorMessage: 'Database cloud belum terhubung.' };
  }

  const check = validatePinRegistrationInput(rawName, pin);
  if (!check.ok) {
    return { ok: false, errorMessage: check.error };
  }

  const { displayName, usernameKey, pin: cleanPin } = check;
  const authKey = await derivePinAuthKey(usernameKey, cleanPin);
  const nowIso = new Date().toISOString();
  const accountId = `pin_${usernameKey}`;

  const accountDoc: PinAccountRecord = {
    accountId,
    usernameKey,
    displayName,
    authKey,
    status: 'pending',
    adminNote: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    reviewedAt: '',
    reviewedBy: '',
  };

  const authDoc: PinAuthRecord = {
    accountId,
    usernameKey,
    displayName,
    status: 'pending',
    adminNote: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COL_PIN_ACCOUNTS, usernameKey), accountDoc);
    batch.set(doc(db, COL_PIN_AUTH, authKey), authDoc);
    await batch.commit();

    return {
      ok: true,
      displayName,
      usernameKey,
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      return {
        ok: false,
        errorMessage: `Nama "${displayName}" sudah terdaftar/diajukan, atau aturan Firestore terbaru belum di-publish oleh Admin. Coba gunakan nama yang lebih spesifik (misal tambahkan nama belakang).`,
      };
    }
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan akun. Coba lagi.',
    };
  }
}

export interface PinLoginOutcome {
  ok: boolean;
  status?: PinAccountStatus | 'not_found';
  session?: ActivePinSession;
  adminNote?: string;
  createdAt?: string;
  errorMessage?: string;
}

/**
 * Verifies Nama + PIN against /pianoPinAuth/{authKey}.
 * Only allows login when Super Admin has set status === 'approved'.
 */
export async function loginWithPinAccount(
  rawName: string,
  pin: string
): Promise<PinLoginOutcome> {
  if (!db) {
    return { ok: false, errorMessage: 'Database cloud belum terhubung.' };
  }

  const check = validatePinRegistrationInput(rawName, pin);
  if (!check.ok) {
    return { ok: false, errorMessage: check.error };
  }

  const { usernameKey, pin: cleanPin } = check;
  const authKey = await derivePinAuthKey(usernameKey, cleanPin);

  try {
    const authSnap = await getDoc(doc(db, COL_PIN_AUTH, authKey));
    if (!authSnap.exists()) {
      return {
        ok: false,
        status: 'not_found',
        errorMessage:
          'Nama atau PIN tidak ditemukan. Pastikan ejaan nama dan 4–6 digit PIN sesuai saat mendaftar.',
      };
    }

    const authData = authSnap.data() as PinAuthRecord;

    if (authData.status === 'pending') {
      return {
        ok: false,
        status: 'pending',
        createdAt: authData.createdAt,
        errorMessage: `Akun "${authData.displayName}" masih menunggu persetujuan Super Admin (${SUPER_ADMIN_EMAIL}). Silakan coba login kembali setelah disetujui.`,
      };
    }

    if (authData.status === 'declined') {
      return {
        ok: false,
        status: 'declined',
        adminNote: authData.adminNote,
        errorMessage: authData.adminNote
          ? `Akun "${authData.displayName}" ditolak/dinonaktifkan oleh Admin. Catatan: ${authData.adminNote}`
          : `Akun "${authData.displayName}" ditolak atau dinonaktifkan oleh Super Admin.`,
      };
    }

    // Double-check workspace exists for approved user
    const wsSnap = await getDoc(doc(db, COL_PIN_WORKSPACES, authKey));
    if (!wsSnap.exists()) {
      return {
        ok: false,
        status: 'pending',
        errorMessage:
          'Akun sudah disetujui namun ruang progres sedang disiapkan. Minta Admin klik Setujui ulang atau tunggu sebentar.',
      };
    }

    return {
      ok: true,
      status: 'approved',
      session: {
        authKey,
        accountId: authData.accountId,
        usernameKey: authData.usernameKey,
        displayName: authData.displayName,
      },
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      return {
        ok: false,
        errorMessage:
          'Akses database PIN ditolak oleh Firestore Rules. Pastikan Super Admin sudah mem-publish firestore.rules terbaru di Firebase Console.',
      };
    }
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Gagal login akun PIN.',
    };
  }
}

export function subscribePinWorkspace(
  authKey: string,
  onData: (ws: PinWorkspaceRecord | null) => void,
  onRevoked?: () => void
): Unsubscribe {
  if (!db) return () => {};
  const ref = doc(db, COL_PIN_WORKSPACES, authKey);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as PinWorkspaceRecord) : null);
    },
    (err) => {
      console.warn('PIN workspace subscription ended:', err.code, err.message);
      if (err.code === 'permission-denied') {
        onRevoked?.();
      }
    }
  );
}

/**
 * Atomically saves a completed piano session into /pianoPinWorkspaces/{authKey}.
 * Preserves server-enforced monotonicity on XP, streakDays, unlockedLevel, and immutable dates.
 */
export async function savePinSessionToFirestore(
  session: ActivePinSession,
  summary: SessionSummary
): Promise<PinWorkspaceRecord> {
  if (!db) {
    throw new Error('Firestore belum terkonfigurasi.');
  }

  const firestore = db;
  const wsRef = doc(firestore, COL_PIN_WORKSPACES, session.authKey);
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

  return runTransaction(firestore, async (tx) => {
    const snap = await tx.get(wsRef);
    if (!snap.exists()) {
      throw new Error('Ruang akun PIN tidak ditemukan atau telah dinonaktifkan oleh Admin.');
    }

    const current = snap.data() as PinWorkspaceRecord;
    const prev = current.progressMap?.[summary.lesson.id];

    const updatedLesson: LessonProgressRecord = {
      ownerId: current.uid,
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

    const nextProgressMap: Record<string, LessonProgressRecord> = {
      ...(current.progressMap || {}),
      [summary.lesson.id]: updatedLesson,
    };

    const sessionRecord: PracticeSessionRecord = {
      id: `pinsess_${Date.now()}`,
      ownerId: current.uid,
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

    const nextSessions = [sessionRecord, ...(current.recentSessions || [])].slice(0, 35);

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

    const nextUnlockedLevel = clampInt(
      Math.max(current.unlockedLevel || 1, computeUnlockedLevel(nextProgressMap)),
      1,
      6
    );

    const allProgressVals = Object.values(nextProgressMap);
    const completedLessonsCount = clampInt(
      Math.max(
        current.completedLessonsCount || 0,
        allProgressVals.filter((p) => p.completed).length
      ),
      0,
      100
    );
    const totalStars = clampInt(
      Math.max(
        current.totalStars || 0,
        allProgressVals.reduce((acc, p) => acc + (p.stars || 0), 0)
      ),
      0,
      300
    );

    const nextWs: PinWorkspaceRecord = {
      ...current,
      xp: clampInt((current.xp || 0) + xpDelta, current.xp || 0, 10000000),
      streakDays: nextStreak,
      lastPracticeDate: today,
      unlockedLevel: nextUnlockedLevel,
      progressMap: nextProgressMap,
      recentSessions: nextSessions,
      completedLessonsCount,
      totalStars,
      updatedAt: nowIso,
    };

    tx.set(wsRef, nextWs);
    return nextWs;
  });
}

export async function updatePinWorkspacePreferences(
  authKey: string,
  patch: Partial<{
    freeAccessMode: boolean;
    preferredViewMode: StageViewMode;
    preferredInputMode: InputMode;
    micSensitivity: number;
  }>
): Promise<void> {
  if (!db) return;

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

  await updateDoc(doc(db, COL_PIN_WORKSPACES, authKey), sanitized);
}
