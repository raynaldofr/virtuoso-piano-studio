import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

/*
 * PRO subscriptions paid with Midtrans QRIS.
 *
 * Firestore (server only: firestore.rules denies clients both collections):
 *   pianoProOrders/{orderId}       { uid, amount, status, qrUrl, createdAt, expiresAt }
 *   pianoProSubscriptions/{uid}    { proUntil, lastOrderId, promo, codeFails }
 *
 * Environment variables (Vercel > Settings > Environment Variables):
 *   FIREBASE_SERVICE_ACCOUNT  service account JSON
 *   MIDTRANS_SERVER_KEY       server key from the Midtrans dashboard
 *   MIDTRANS_PRODUCTION       "true" to take real payments (default: sandbox)
 *   PRO_PROMO_CODE            code that lowers the price to PRICE.promo
 *   PRO_ADMIN_CODE            code that unlocks PRO without paying
 * The repository is public, so the codes must never be written in it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const QR_MINUTES = 15;
const DURATION_DAYS = 30;

/** Rupiah per DURATION_DAYS: normal price, price during the promo period, price with the promo code. */
const PRICE = { normal: 300000, sale: 99000, promo: 49000 };

/**
 * End of the promo period, e.g. '2027-03-31T23:59:59+07:00'. After it PRO costs PRICE.normal and
 * nothing is crossed out. null: no end date set yet.
 */
const SALE_ENDS: string | null = null;

/** PRO length granted by the admin code. */
const ADMIN_CODE_DAYS = 365;

/** Wrong codes allowed per account per hour, so codes can't be guessed by trying. */
const MAX_CODE_FAILS = 5;

const MIDTRANS_BASE =
  process.env.MIDTRANS_BASE_URL ||
  (process.env.MIDTRANS_PRODUCTION === 'true'
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com');

const IDENTITY_BASE = process.env.IDENTITY_BASE_URL || 'https://identitytoolkit.googleapis.com';

const isConfigured = Boolean(
  process.env.FIREBASE_SERVICE_ACCOUNT && process.env.MIDTRANS_SERVER_KEY
);

interface Order {
  uid: string;
  amount: number;
  status: 'pending' | 'paid' | 'closed';
  qrUrl: string;
  createdAt: number;
  expiresAt: number;
}

interface Subscription {
  proUntil?: number;
  lastOrderId?: string;
  promo?: boolean;
  codeFails?: number[];
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function adminApp() {
  return (
    getApps()[0] ??
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT as string)) })
  );
}

const orders = () => getFirestore(adminApp()).collection('pianoProOrders');
const subscriptions = () => getFirestore(adminApp()).collection('pianoProSubscriptions');

async function requireUid(req: IncomingMessage): Promise<string> {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) throw new HttpError(401, 'Silakan masuk dengan Google dulu.');
  // Firebase checks the token. firebase-admin/auth would do it too, but it crashes on Vercel.
  const res = await fetch(`${IDENTITY_BASE}/v1/accounts:lookup?key=${firebaseConfig.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });
  if (res.status >= 500) throw new Error(`Token lookup failed: ${res.status}`);
  const body = (await res.json()) as { users?: { localId: string }[] };
  const uid = body.users?.[0]?.localId;
  if (!uid) throw new HttpError(401, 'Sesi login berakhir. Silakan masuk lagi.');
  return uid;
}

async function midtrans(path: string, body?: unknown): Promise<Record<string, unknown>> {
  const key = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString('base64');
  const res = await fetch(`${MIDTRANS_BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${key}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return (await res.json()) as Record<string, unknown>;
}

/**
 * Asks Midtrans for the real state of an order and, if it was paid, extends the
 * subscription exactly once. The notification body is never trusted, so a forged
 * notification can only trigger this lookup.
 */
export async function settleOrder(orderId: string): Promise<void> {
  const orderRef = orders().doc(orderId);
  const order = (await orderRef.get()).data() as Order | undefined;
  if (!order || order.status === 'paid') return;

  const result = await midtrans(`/v2/${encodeURIComponent(orderId)}/status`);
  const state = result.transaction_status;

  if (state === 'settlement' && Number(result.gross_amount) === order.amount) {
    await getFirestore(adminApp()).runTransaction(async (tx) => {
      const subRef = subscriptions().doc(order.uid);
      const [freshOrder, sub] = [await tx.get(orderRef), await tx.get(subRef)];
      if (freshOrder.data()?.status === 'paid') return;
      const currentUntil = (sub.data() as Subscription | undefined)?.proUntil ?? 0;
      const proUntil = Math.max(Date.now(), currentUntil) + DURATION_DAYS * DAY_MS;
      tx.update(orderRef, { status: 'paid', paidAt: Date.now() });
      tx.set(subRef, { proUntil }, { merge: true });
    });
  } else if (state === 'expire' || state === 'cancel' || state === 'deny' || state === 'failure') {
    await orderRef.update({ status: 'closed' });
  }
}

const priceFor = (sub?: Subscription) => {
  if (sub?.promo) return PRICE.promo;
  const saleOver = SALE_ENDS !== null && Date.now() > Date.parse(SALE_ENDS);
  return saleOver ? PRICE.normal : PRICE.sale;
};

const statusBody = (sub?: Subscription) => ({
  configured: isConfigured,
  proUntil: sub?.proUntil ?? 0,
  normalPriceIdr: PRICE.normal,
  priceIdr: priceFor(sub),
  saleEnds: SALE_ENDS,
  promoApplied: Boolean(sub?.promo),
  durationDays: DURATION_DAYS,
  pending: null as null | { orderId: string; qrUrl: string; amount: number; expiresAt: number },
});

export async function getStatus(uid: string) {
  const subRef = subscriptions().doc(uid);
  let sub = (await subRef.get()).data() as Subscription | undefined;
  let pending = statusBody().pending;

  if (sub?.lastOrderId) {
    const orderRef = orders().doc(sub.lastOrderId);
    let order = (await orderRef.get()).data() as Order | undefined;
    if (order?.status === 'pending') {
      // Covers a late or lost notification while the user is looking at the QR code.
      await settleOrder(sub.lastOrderId);
      order = (await orderRef.get()).data() as Order;
      sub = (await subRef.get()).data() as Subscription;
    }
    if (order?.status === 'pending' && order.expiresAt > Date.now()) {
      pending = {
        orderId: sub?.lastOrderId ?? '',
        qrUrl: order.qrUrl,
        amount: order.amount,
        expiresAt: order.expiresAt,
      };
    }
  }

  return { ...statusBody(sub), pending };
}

/** Promo code: lower price from now on, renewals included. Admin code: PRO without paying. */
export async function redeemCode(uid: string, body: unknown) {
  const input = (body as { code?: unknown } | undefined)?.code;
  const code = typeof input === 'string' ? input.trim() : '';
  const subRef = subscriptions().doc(uid);

  const accepted = await getFirestore(adminApp()).runTransaction(async (tx) => {
    const sub = (await tx.get(subRef)).data() as Subscription | undefined;
    const hourAgo = Date.now() - 60 * 60 * 1000;
    const fails = (sub?.codeFails ?? []).filter((at) => at > hourAgo);
    if (fails.length >= MAX_CODE_FAILS) {
      throw new HttpError(429, 'Terlalu banyak kode salah. Coba lagi satu jam lagi.');
    }
    if (code && code === process.env.PRO_ADMIN_CODE) {
      const proUntil = Math.max(sub?.proUntil ?? 0, Date.now() + ADMIN_CODE_DAYS * DAY_MS);
      tx.set(subRef, { proUntil, adminCodeAt: Date.now() }, { merge: true });
      return true;
    }
    if (code && code.toLowerCase() === process.env.PRO_PROMO_CODE?.toLowerCase()) {
      // Drop the QR code made at the old price; it still counts if it was already paid.
      tx.set(subRef, { promo: true, lastOrderId: '' }, { merge: true });
      return true;
    }
    tx.set(subRef, { codeFails: [...fails, Date.now()] }, { merge: true });
    return false;
  });

  if (!accepted) throw new HttpError(400, 'Kode tidak dikenal. Periksa lagi penulisannya.');
  return getStatus(uid);
}

export async function createCheckout(uid: string) {
  const current = await getStatus(uid);
  if (current.pending) return current;

  const amount = current.priceIdr;
  const orderId = `piano-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const charge = await midtrans('/v2/charge', {
    payment_type: 'qris',
    transaction_details: { order_id: orderId, gross_amount: amount },
    item_details: [
      { id: 'pro-30', price: amount, quantity: 1, name: `Virtuoso Piano PRO ${DURATION_DAYS} hari` },
    ],
    custom_expiry: { expiry_duration: QR_MINUTES, unit: 'minute' },
  });

  const actions = (charge.actions ?? []) as { name: string; url: string }[];
  const qrUrl = actions.find((a) => a.name === 'generate-qr-code')?.url;
  if (!qrUrl) {
    console.error('Midtrans charge failed:', charge.status_code, charge.status_message);
    throw new HttpError(502, 'Kode QRIS gagal dibuat. Coba lagi sebentar.');
  }

  const createdAt = Date.now();
  const order: Order = {
    uid,
    amount,
    status: 'pending',
    qrUrl,
    createdAt,
    expiresAt: createdAt + QR_MINUTES * 60 * 1000,
  };
  await orders().doc(orderId).set(order);
  await subscriptions().doc(uid).set({ lastOrderId: orderId }, { merge: true });
  return {
    ...current,
    pending: { orderId, qrUrl, amount: order.amount, expiresAt: order.expiresAt },
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Wraps a signed-in endpoint. The app calls from https://localhost, hence CORS. */
export function userEndpoint(
  method: 'GET' | 'POST',
  run: (uid: string, body: unknown) => Promise<unknown>
) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== method) return sendJson(res, 405, { error: 'Metode tidak didukung.' });
    if (!isConfigured && method === 'POST') {
      return sendJson(res, 503, { error: 'Pembayaran belum diaktifkan.' });
    }
    // Visitors who aren't signed in still need to know whether PRO is on sale, and its price.
    if (method === 'GET' && (!isConfigured || !req.headers.authorization)) {
      return sendJson(res, 200, statusBody());
    }
    try {
      sendJson(res, 200, await run(await requireUid(req), req.body));
    } catch (err) {
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
      console.error('PRO endpoint failed:', err);
      sendJson(res, 500, { error: 'Server sedang bermasalah. Coba lagi sebentar.' });
    }
  };
}

/** Midtrans payment notification. A non-200 answer makes Midtrans retry later. */
export async function handleNotification(
  req: IncomingMessage & { body?: { order_id?: unknown } },
  res: ServerResponse
) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
  if (!isConfigured) return sendJson(res, 503, { error: 'Not configured' });
  const orderId = req.body?.order_id;
  if (typeof orderId !== 'string' || !/^piano-[0-9]+-[0-9a-f]+$/.test(orderId)) {
    return sendJson(res, 200, { ignored: true });
  }
  try {
    await settleOrder(orderId);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('Notification failed:', err);
    sendJson(res, 500, { error: 'Retry later' });
  }
}
