import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { FREE_SECONDS_PER_DAY, PRO_API_BASE, isProGateEnabled } from './config';

const USAGE_KEY = 'virtuoso_piano_free_usage_v1';
const PRO_CACHE_KEY = 'virtuoso_piano_pro_cache_v1';
const POLL_MS = 5000;

export interface PendingPayment {
  orderId: string;
  qrUrl: string;
  amount: number;
  expiresAt: number;
}

interface ProStatus {
  configured: boolean;
  proUntil: number;
  priceIdr: number;
  durationDays: number;
  pending: PendingPayment | null;
}

export interface ProState {
  isPro: boolean;
  proUntil: number;
  freeSecondsLeft: number;
  status: ProStatus | null;
  busy: boolean;
  error: string | null;
  startPayment: () => Promise<void>;
}

function localDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function readUsedSeconds(): number {
  try {
    const raw = JSON.parse(window.localStorage.getItem(USAGE_KEY) || '{}');
    return raw.date === localDate() && Number.isFinite(raw.used) ? raw.used : 0;
  } catch {
    return 0;
  }
}

function writeUsedSeconds(used: number): void {
  try {
    window.localStorage.setItem(USAGE_KEY, JSON.stringify({ date: localDate(), used }));
  } catch {
    // Ignore storage failures
  }
}

/** Last known PRO expiry, so subscribers can still practise while offline. */
function readCachedProUntil(uid: string): number {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PRO_CACHE_KEY) || '{}');
    return raw.uid === uid && Number.isFinite(raw.proUntil) ? raw.proUntil : 0;
  } catch {
    return 0;
  }
}

function writeCachedProUntil(uid: string, proUntil: number): void {
  try {
    window.localStorage.setItem(PRO_CACHE_KEY, JSON.stringify({ uid, proUntil }));
  } catch {
    // Ignore storage failures
  }
}

async function callProApi(user: User, path: string, method: 'GET' | 'POST'): Promise<ProStatus> {
  const token = await user.getIdToken();
  const res = await fetch(`${PRO_API_BASE}/api/pro/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Server pembayaran sedang bermasalah.');
  return body as ProStatus;
}

export function usePro(
  user: User | null,
  options: { alwaysPro: boolean; countingTime: boolean }
): ProState {
  const { alwaysPro, countingTime } = options;
  const [now, setNow] = useState(() => Date.now());
  const [used, setUsed] = useState(readUsedSeconds);
  const [status, setStatus] = useState<ProStatus | null>(null);
  const [cachedProUntil, setCachedProUntil] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyStatus = useCallback((uid: string, next: ProStatus) => {
    setStatus(next);
    // An unconfigured server knows nothing about subscriptions, so keep the cache.
    if (next.configured) {
      writeCachedProUntil(uid, next.proUntil);
      setCachedProUntil(next.proUntil);
    }
  }, []);

  useEffect(() => {
    setStatus(null);
    setError(null);
    setCachedProUntil(user ? readCachedProUntil(user.uid) : 0);
  }, [user]);

  const proUntil = cachedProUntil;
  const isPro = alwaysPro || proUntil > now;
  const pending = status?.pending && status.pending.expiresAt > now ? status.pending : null;
  const waitingForPayment = pending !== null;

  // Check on sign-in and whenever the app returns to the foreground (e.g. back from an
  // e-wallet), and keep checking while a QR code is waiting to be paid.
  useEffect(() => {
    if (!isProGateEnabled || !user) return;
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const next = await callProApi(user, 'status', 'GET');
        if (active) applyStatus(user.uid, next);
      } catch (err) {
        console.warn('PRO status check failed:', err);
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = waitingForPayment ? window.setInterval(refresh, POLL_MS) : undefined;
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [applyStatus, user, waitingForPayment]);

  useEffect(() => {
    if (!isProGateEnabled) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (countingTime && !isPro && !document.hidden) {
        writeUsedSeconds(readUsedSeconds() + 1);
      }
      setUsed(readUsedSeconds());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countingTime, isPro]);

  const startPayment = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      applyStatus(user.uid, await callProApi(user, 'checkout', 'POST'));
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Tidak bisa terhubung. Periksa internet lalu coba lagi.'
          : err instanceof Error
            ? err.message
            : 'Pembayaran belum bisa dibuat.'
      );
    } finally {
      setBusy(false);
    }
  }, [applyStatus, user]);

  return {
    isPro,
    proUntil,
    freeSecondsLeft: Math.max(0, FREE_SECONDS_PER_DAY - used),
    status: status ? { ...status, pending } : null,
    busy,
    error,
    startPayment,
  };
}
