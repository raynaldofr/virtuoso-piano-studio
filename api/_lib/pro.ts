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
 *   pianoProSubscriptions/{uid}    { proUntil, lastOrderId }
 *
 * Environment variables (Vercel > Settings > Environment Variables):
 *   FIREBASE_SERVICE_ACCOUNT  service account JSON
 *   MIDTRANS_SERVER_KEY       server key from the Midtrans dashboard
 *   MIDTRANS_PRODUCTION       "true" to take real payments (default: sandbox)
 *   PRO_PRICE_IDR             price in rupiah (default 49000)
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const QR_MINUTES = 15;
const DURATION_DAYS = 30;
const PRICE_IDR = Number(process.env.PRO_PRICE_IDR) || 49000;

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
  proUntil: number;
  lastOrderId: string;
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

export async function getStatus(uid: string) {
  const subRef = subscriptions().doc(uid);
  let sub = (await subRef.get()).data() as Subscription | undefined;
  let pending = null;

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
        orderId: sub.lastOrderId,
        qrUrl: order.qrUrl,
        amount: order.amount,
        expiresAt: order.expiresAt,
      };
    }
  }

  return {
    configured: true,
    proUntil: sub?.proUntil ?? 0,
    priceIdr: PRICE_IDR,
    durationDays: DURATION_DAYS,
    pending,
  };
}

export async function createCheckout(uid: string) {
  const current = await getStatus(uid);
  if (current.pending) return current;

  const orderId = `piano-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const charge = await midtrans('/v2/charge', {
    payment_type: 'qris',
    transaction_details: { order_id: orderId, gross_amount: PRICE_IDR },
    item_details: [
      { id: 'pro-30', price: PRICE_IDR, quantity: 1, name: `Virtuoso Piano PRO ${DURATION_DAYS} hari` },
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
    amount: PRICE_IDR,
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
export function userEndpoint(method: 'GET' | 'POST', run: (uid: string) => Promise<unknown>) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== method) return sendJson(res, 405, { error: 'Metode tidak didukung.' });
    if (!isConfigured) {
      if (method === 'POST') return sendJson(res, 503, { error: 'Pembayaran belum diaktifkan.' });
      return sendJson(res, 200, {
        configured: false,
        proUntil: 0,
        priceIdr: PRICE_IDR,
        durationDays: DURATION_DAYS,
        pending: null,
      });
    }
    try {
      sendJson(res, 200, await run(await requireUid(req)));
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
