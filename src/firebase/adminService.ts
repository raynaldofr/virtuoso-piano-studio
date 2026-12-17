import {
  Unsubscribe,
  collection,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  COL_PIN_ACCOUNTS,
  COL_PIN_AUTH,
  COL_PIN_WORKSPACES,
  derivePinAuthKey,
} from './pinAuthService';
import {
  AdminUserOverview,
  LessonProgressRecord,
  PinAccountRecord,
  PinAuthRecord,
  PinWorkspaceRecord,
  PracticeSessionRecord,
  UserProfile,
} from '../types/music';

const COL_USERS = 'pianoUsers';
const COL_PROGRESS = 'pianoLessonProgress';
const COL_SESSIONS = 'pianoPracticeSessions';

/**
 * Real-time subscription to all PIN account applications (pending, approved, declined).
 * Restricted by Firestore Rules to Super Admin (reimundoraynaldo@gmail.com).
 */
export function subscribeAdminPinAccounts(
  onData: (accounts: PinAccountRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};

  return onSnapshot(
    collection(db, COL_PIN_ACCOUNTS),
    (snap) => {
      const list: PinAccountRecord[] = [];
      snap.forEach((docSnap) => {
        list.push(docSnap.data() as PinAccountRecord);
      });
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onData(list);
    },
    (err) => {
      console.error('Admin PIN accounts subscription error:', err);
      onError?.(err);
    }
  );
}

/**
 * Approves a pending (or re-activates a declined) Nama + PIN account atomically via transaction.
 * Reads authoritative account and workspace documents inside the transaction so concurrent
 * admin tabs or progress updates can never race or overwrite existing progress.
 */
export async function approvePinAccount(
  account: PinAccountRecord,
  adminEmail: string
): Promise<void> {
  if (!db) throw new Error('Firestore belum terhubung.');
  const firestore = db;
  const accountRef = doc(firestore, COL_PIN_ACCOUNTS, account.usernameKey);

  await runTransaction(firestore, async (tx) => {
    const accSnap = await tx.get(accountRef);
    if (!accSnap.exists()) {
      throw new Error('Data pengajuan akun PIN tidak ditemukan.');
    }
    const latestAccount = accSnap.data() as PinAccountRecord;
    const authRef = doc(firestore, COL_PIN_AUTH, latestAccount.authKey);
    const wsRef = doc(firestore, COL_PIN_WORKSPACES, latestAccount.authKey);

    const existingWs = await tx.get(wsRef);
    const nowIso = new Date().toISOString();

    const updatedAccount: PinAccountRecord = {
      ...latestAccount,
      status: 'approved',
      adminNote: '',
      reviewedAt: nowIso,
      reviewedBy: adminEmail.toLowerCase(),
      updatedAt: nowIso,
    };
    tx.set(accountRef, updatedAccount);

    const updatedAuth: PinAuthRecord = {
      accountId: latestAccount.accountId,
      usernameKey: latestAccount.usernameKey,
      displayName: latestAccount.displayName,
      status: 'approved',
      adminNote: '',
      createdAt: latestAccount.createdAt,
      updatedAt: nowIso,
    };
    tx.set(authRef, updatedAuth);

    if (!existingWs.exists()) {
      const freshWorkspace: PinWorkspaceRecord = {
        uid: latestAccount.accountId,
        usernameKey: latestAccount.usernameKey,
        displayName: latestAccount.displayName,
        xp: 0,
        streakDays: 0,
        lastPracticeDate: '',
        unlockedLevel: 1,
        freeAccessMode: false,
        preferredViewMode: 'hybrid',
        preferredInputMode: 'mic',
        micSensitivity: 1.0,
        progressMap: {},
        recentSessions: [],
        completedLessonsCount: 0,
        totalStars: 0,
        createdAt: latestAccount.createdAt,
        approvedAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(wsRef, freshWorkspace);
    }
  });
}

/**
 * Declines a pending request or disables an active PIN account atomically via transaction.
 * Immediately blocks login and workspace access at the Firestore Rules layer
 * while preserving historical progress if Admin later re-approves.
 */
export async function declinePinAccount(
  account: PinAccountRecord,
  adminEmail: string,
  adminNote = ''
): Promise<void> {
  if (!db) throw new Error('Firestore belum terhubung.');
  const firestore = db;
  const cleanNote = adminNote.trim().slice(0, 200);
  const accountRef = doc(firestore, COL_PIN_ACCOUNTS, account.usernameKey);

  await runTransaction(firestore, async (tx) => {
    const accSnap = await tx.get(accountRef);
    if (!accSnap.exists()) {
      throw new Error('Data akun PIN tidak ditemukan.');
    }
    const latestAccount = accSnap.data() as PinAccountRecord;
    const authRef = doc(firestore, COL_PIN_AUTH, latestAccount.authKey);
    const nowIso = new Date().toISOString();

    const updatedAccount: PinAccountRecord = {
      ...latestAccount,
      status: 'declined',
      adminNote: cleanNote,
      reviewedAt: nowIso,
      reviewedBy: adminEmail.toLowerCase(),
      updatedAt: nowIso,
    };
    tx.set(accountRef, updatedAccount);

    const updatedAuth: PinAuthRecord = {
      accountId: latestAccount.accountId,
      usernameKey: latestAccount.usernameKey,
      displayName: latestAccount.displayName,
      status: 'declined',
      adminNote: cleanNote,
      createdAt: latestAccount.createdAt,
      updatedAt: nowIso,
    };
    tx.set(authRef, updatedAuth);
  });
}

/**
 * Atomically resets a PIN user's PIN via Firestore transaction so concurrent practice
 * saves cannot be dropped during workspace migration to the new PBKDF2 capability key.
 */
export async function resetPinAccountPin(
  account: PinAccountRecord,
  newPin: string,
  adminEmail: string
): Promise<void> {
  if (!db) throw new Error('Firestore belum terhubung.');
  const firestore = db;
  const cleanPin = newPin.trim();
  if (!/^[0-9]{4,6}$/.test(cleanPin)) {
    throw new Error('PIN baru harus berupa 4 sampai 6 digit angka.');
  }

  const newAuthKey = await derivePinAuthKey(account.usernameKey, cleanPin);
  const accountRef = doc(firestore, COL_PIN_ACCOUNTS, account.usernameKey);

  await runTransaction(firestore, async (tx) => {
    const accSnap = await tx.get(accountRef);
    if (!accSnap.exists()) {
      throw new Error('Akun PIN tidak ditemukan.');
    }
    const latestAccount = accSnap.data() as PinAccountRecord;
    if (newAuthKey === latestAccount.authKey) {
      throw new Error('PIN baru sama dengan PIN sebelumnya.');
    }

    const oldAuthRef = doc(firestore, COL_PIN_AUTH, latestAccount.authKey);
    const newAuthRef = doc(firestore, COL_PIN_AUTH, newAuthKey);
    const oldWsRef = doc(firestore, COL_PIN_WORKSPACES, latestAccount.authKey);
    const newWsRef = doc(firestore, COL_PIN_WORKSPACES, newAuthKey);

    const oldWsSnap = await tx.get(oldWsRef);
    const nowIso = new Date().toISOString();

    const updatedAccount: PinAccountRecord = {
      ...latestAccount,
      authKey: newAuthKey,
      reviewedAt: nowIso,
      reviewedBy: adminEmail.toLowerCase(),
      updatedAt: nowIso,
    };
    tx.set(accountRef, updatedAccount);

    const newAuthDoc: PinAuthRecord = {
      accountId: latestAccount.accountId,
      usernameKey: latestAccount.usernameKey,
      displayName: latestAccount.displayName,
      status: latestAccount.status,
      adminNote: latestAccount.adminNote,
      createdAt: latestAccount.createdAt,
      updatedAt: nowIso,
    };
    tx.set(newAuthRef, newAuthDoc);
    tx.delete(oldAuthRef);

    if (oldWsSnap.exists()) {
      const oldWs = oldWsSnap.data() as PinWorkspaceRecord;
      tx.set(newWsRef, {
        ...oldWs,
        updatedAt: nowIso,
      });
      tx.delete(oldWsRef);
    }
  });
}

/**
 * Fetches all registered piano users (both Google Gmail users and Approved PIN users)
 * along with join dates, completion counts, XP, stars, and detailed lesson/session progress.
 */
export async function fetchAdminAllUsersOverview(): Promise<AdminUserOverview[]> {
  if (!db) return [];

  const [usersSnap, progressSnap, sessionsSnap, pinAccountsSnap, pinWorkspacesSnap] =
    await Promise.all([
      getDocs(collection(db, COL_USERS)),
      getDocs(collection(db, COL_PROGRESS)),
      getDocs(collection(db, COL_SESSIONS)),
      getDocs(collection(db, COL_PIN_ACCOUNTS)),
      getDocs(collection(db, COL_PIN_WORKSPACES)),
    ]);

  // Index Gmail users' progress and sessions by ownerId
  const progressByUid = new Map<string, Record<string, LessonProgressRecord>>();
  progressSnap.forEach((docSnap) => {
    const rec = { ...(docSnap.data() as LessonProgressRecord), id: docSnap.id };
    const map = progressByUid.get(rec.ownerId) || {};
    map[rec.lessonId] = rec;
    progressByUid.set(rec.ownerId, map);
  });

  const sessionsByUid = new Map<string, PracticeSessionRecord[]>();
  sessionsSnap.forEach((docSnap) => {
    const rec = { ...(docSnap.data() as PracticeSessionRecord), id: docSnap.id };
    const list = sessionsByUid.get(rec.ownerId) || [];
    list.push(rec);
    sessionsByUid.set(rec.ownerId, list);
  });

  const rows: AdminUserOverview[] = [];

  // 1. Google Gmail users
  usersSnap.forEach((docSnap) => {
    const u = docSnap.data() as UserProfile;
    const pMap = progressByUid.get(u.uid) || {};
    const pVals = Object.values(pMap);
    const sList = (sessionsByUid.get(u.uid) || []).sort((a, b) =>
      String(b?.playedAt || '').localeCompare(String(a?.playedAt || ''))
    );

    rows.push({
      id: u.uid,
      accountType: 'gmail',
      displayName: u.displayName || 'Pianis Gmail',
      identifier: u.email || u.uid,
      photoURL: u.photoURL || '',
      status: 'active',
      joinedAt: u.createdAt || '',
      lastPracticeDate: u.lastPracticeDate || '',
      unlockedLevel: u.unlockedLevel || 1,
      xp: u.xp || 0,
      streakDays: u.streakDays || 0,
      completedLessonsCount: pVals.filter((p) => p.completed).length,
      totalStars: pVals.reduce((acc, p) => acc + (p.stars || 0), 0),
      totalSessionsCount: sList.length,
      progressMap: pMap,
      recentSessions: sList.slice(0, 30),
    });
  });

  // 2. PIN Accounts + Workspaces
  const accountByKey = new Map<string, PinAccountRecord>();
  pinAccountsSnap.forEach((docSnap) => {
    const acc = docSnap.data() as PinAccountRecord;
    accountByKey.set(acc.authKey, acc);
  });

  const wsByKey = new Map<string, PinWorkspaceRecord>();
  pinWorkspacesSnap.forEach((docSnap) => {
    wsByKey.set(docSnap.id, docSnap.data() as PinWorkspaceRecord);
  });

  accountByKey.forEach((acc, authKey) => {
    // Only show approved accounts (or accounts that already accumulated workspace progress) in User List
    const ws = wsByKey.get(authKey);
    if (acc.status !== 'approved' && !ws) return;

    const pMap = ws?.progressMap && typeof ws.progressMap === 'object' ? ws.progressMap : {};
    const pVals = Object.values(pMap).filter((p) => p && typeof p === 'object');
    const rawSessions = Array.isArray(ws?.recentSessions) ? ws.recentSessions : [];
    const sList = rawSessions
      .filter((s) => s && typeof s === 'object')
      .sort((a, b) => String(b?.playedAt || '').localeCompare(String(a?.playedAt || '')));

    rows.push({
      id: acc.accountId,
      accountType: 'pin',
      displayName: acc.displayName,
      identifier: `@${acc.usernameKey}`,
      usernameKey: acc.usernameKey,
      authKey: acc.authKey,
      status: acc.status,
      joinedAt: acc.createdAt,
      approvedAt: ws?.approvedAt || acc.reviewedAt || '',
      lastPracticeDate: ws?.lastPracticeDate || '',
      unlockedLevel: ws?.unlockedLevel || 1,
      xp: ws?.xp || 0,
      streakDays: ws?.streakDays || 0,
      completedLessonsCount: ws?.completedLessonsCount ?? pVals.filter((p) => p.completed).length,
      totalStars: ws?.totalStars ?? pVals.reduce((accSum, p) => accSum + (p.stars || 0), 0),
      totalSessionsCount: sList.length,
      progressMap: pMap,
      recentSessions: sList,
    });
  });

  // Sort newest joined first
  rows.sort((a, b) => String(b.joinedAt || '').localeCompare(String(a.joinedAt || '')));
  return rows;
}
