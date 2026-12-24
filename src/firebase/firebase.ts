import { FirebaseApp, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';
import { GOOGLE_WEB_CLIENT_ID, isNativeApp } from '../pro/config';
import { NativeGoogleSignIn } from '../pro/nativePlugins';

interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

const resolvedConfig: FirebaseResolvedConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || appletConfig.apiKey || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || appletConfig.appId || '',
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId || '(default)',
};

export const isFirebaseConfigured = Boolean(
  resolvedConfig.apiKey && resolvedConfig.projectId && resolvedConfig.appId
);

export const firebaseProjectId = resolvedConfig.projectId;
export const firestoreDatabaseId = resolvedConfig.firestoreDatabaseId;

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp({
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    storageBucket: resolvedConfig.storageBucket,
    messagingSenderId: resolvedConfig.messagingSenderId,
    appId: resolvedConfig.appId,
  });
  // The app signs in natively, so it must not load the popup helper (it needs authDomain cookies).
  authInstance = isNativeApp
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : getAuth(app);
  dbInstance =
    resolvedConfig.firestoreDatabaseId && resolvedConfig.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);
}

export const auth = authInstance;
export const db = dbInstance;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneBrowserUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export interface SignInOutcome {
  ok: boolean;
  needsStandaloneBrowser?: boolean;
  errorMessage?: string;
}

/** Android: Google blocks OAuth popups inside WebViews, so use the system account picker. */
async function signInWithNativeGoogle(firebaseAuth: Auth): Promise<SignInOutcome> {
  try {
    const { idToken } = await NativeGoogleSignIn.signIn({ webClientId: GOOGLE_WEB_CLIENT_ID });
    await signInWithCredential(firebaseAuth, GoogleAuthProvider.credential(idToken));
    return { ok: true };
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    if (code === 'CANCELLED') return { ok: false };
    console.error('Native Google sign-in failed:', err);
    return {
      ok: false,
      errorMessage:
        code === 'NO_CREDENTIAL'
          ? 'Tidak ada akun Google yang bisa dipakai. Tambahkan akun Google di pengaturan HP lalu coba lagi.'
          : 'Login Google gagal. Periksa internet lalu coba lagi.',
    };
  }
}

/**
 * Signs in with Google via signInWithPopup (never signInWithRedirect).
 * Includes 127.0.0.1 -> localhost normalization and embedded webview fallback detection.
 */
export async function signInWithGoogle(): Promise<SignInOutcome> {
  if (!auth) {
    return {
      ok: false,
      errorMessage: 'Konfigurasi Firebase belum terhubung.',
    };
  }

  if (isNativeApp) return signInWithNativeGoogle(auth);

  // Firebase Auth pre-authorizes localhost, not 127.0.0.1
  const currentUrl = new URL(window.location.href);
  if (currentUrl.hostname === '127.0.0.1') {
    currentUrl.hostname = 'localhost';
    window.location.replace(currentUrl.toString());
    return { ok: false };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await signInWithPopup(auth, provider);
    return { ok: true };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';

    const popupFallbackCodes = new Set([
      'auth/popup-blocked',
      'auth/popup-closed-by-user',
      'auth/cancelled-popup-request',
      'auth/unauthorized-domain',
    ]);

    if (isEmbeddedIframe() || popupFallbackCodes.has(code)) {
      return {
        ok: false,
        needsStandaloneBrowser: true,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'Domain ini belum terdaftar di Authorized Domains Firebase Auth, atau buka di jendela browser langsung.'
            : 'Popup login diblokir oleh browser/preview. Silakan buka di tab browser penuh untuk Login Google.',
      };
    }

    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google. Silakan coba lagi.',
    };
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  if (isNativeApp) await NativeGoogleSignIn.signOut();
  await signOut(auth);
}
