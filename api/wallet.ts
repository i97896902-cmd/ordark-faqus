import type { IncomingMessage, ServerResponse } from 'http';
import {
  getAdminServices,
  verifyBearerToken,
  verifyAppCheckToken,
  checkRateLimit,
  verifyOriginAndCors,
  getClientIp,
  getRequestId,
  logSecurityEvent,
  isVerifiedAdmin,
  writeAuditLog,
  logStructured,
} from './_admin.js';
import { validatePostRequestAndBody, walletActionBodySchema } from './_schemas.js';
import { SERVER_MESSAGES } from './_messages.js';
import { COLLECTIONS, IDEMPOTENCY_KEY_REGEX } from '../shared/index.js';

const inFlightWalletLocks = new Map<string, Promise<unknown>>();

async function withWalletLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  const previous = inFlightWalletLocks.get(lockKey) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  inFlightWalletLocks.set(lockKey, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (inFlightWalletLocks.get(lockKey) === chained) {
      inFlightWalletLocks.delete(lockKey);
    }
  }
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse & { status: (code: number) => typeof res; json: (body: unknown) => void }
) {
  const requestId = getRequestId(req, res);

  if (!verifyOriginAndCors(req, res)) {
    return res.status(403).json({ error: SERVER_MESSAGES.CSRF_ORIGIN_BLOCKED });
  }

  const validation = validatePostRequestAndBody(req, res, walletActionBodySchema);
  if (!validation.ok) {
    return;
  }
  const body = validation.data;

  const clientIp = getClientIp(req);
  if (!(await verifyAppCheckToken(req, clientIp, requestId))) {
    return res.status(403).json({ error: SERVER_MESSAGES.APP_CHECK_INVALID });
  }

  if (!(await checkRateLimit(`wallet-ip:${clientIp}`, 20, 60_000))) {
    return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
  }

  try {
    const decoded = await verifyBearerToken(req.headers?.authorization, clientIp, requestId);
    if (!(await checkRateLimit(`wallet-uid:${decoded.uid}`, 15, 60_000))) {
      return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
    }

    const isOwnerAdmin = isVerifiedAdmin(decoded);
    const { adminDb } = getAdminServices();
    const nowIso = new Date().toISOString();

    // 1. One-time Welcome Balance (50 EGP) per verified non-anonymous Firebase Auth user
    if (body.action === 'grant_welcome') {
      const signInProvider = decoded.firebase?.sign_in_provider;
      const isVerifiedIdentity =
        decoded.email_verified === true || Boolean(decoded.phone_number);

      if (signInProvider === 'anonymous' || !isVerifiedIdentity) {
        return res.status(403).json({
          error: SERVER_MESSAGES.WELCOME_BONUS_REQUIRES_VERIFIED,
        });
      }

      const userRef = adminDb.collection(COLLECTIONS.USERS).doc(decoded.uid);
      const result = await withWalletLock(`welcome:${decoded.uid}`, () =>
        adminDb.runTransaction(async (tx) => {
          const userSnap = await tx.get(userRef);
          const data = userSnap.data() || {};
          if (data.welcomeBonusGranted === true) {
            return { granted: false, balance: Number(data.walletBalance) || 0 };
          }
          const newBalance = (Number(data.walletBalance) || 0) + 50;
          tx.set(
            userRef,
            {
              uid: decoded.uid,
              walletBalance: newBalance,
              welcomeBonusGranted: true,
              updatedAt: nowIso,
            },
            { merge: true }
          );
          const txId = `welcome_${decoded.uid}`;
          tx.set(adminDb.collection(COLLECTIONS.WALLET_TRANSACTIONS).doc(txId), {
            id: txId,
            userId: decoded.uid,
            type: 'welcome_bonus',
            amount: 50,
            balanceAfter: newBalance,
            description: 'رصيد ترحيبي هدية من اوردارك',
            createdAt: nowIso,
          });
          return { granted: true, balance: newBalance };
        })
      );

      if (result.granted) {
        await writeAuditLog(adminDb, {
          actorUid: decoded.uid,
          actorRole: 'customer',
          action: 'WALLET_WELCOME_BONUS',
          targetId: decoded.uid,
          ip: clientIp,
          requestId,
          metadata: { amount: 50, balanceAfter: result.balance },
        });
      }

      return res.status(200).json({ ok: true, ...result });
    }

    // 2. Award Cashback (Admin only, Idempotent by orderId, requires existing delivered order owned by targetUserId)
    if (body.action === 'cashback') {
      if (!isOwnerAdmin) {
        logSecurityEvent('FORBIDDEN_ACCESS', {
          requestId,
          action: 'wallet_cashback',
          uid: decoded.uid,
        });
        return res.status(403).json({ error: SERVER_MESSAGES.FORBIDDEN_ADMIN });
      }
      const orderId = body.orderId || '';
      const targetUserId = body.targetUserId || '';
      if (!orderId || !targetUserId) {
        return res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
      }

      const orderRef = adminDb.collection(COLLECTIONS.ORDERS).doc(orderId);
      const userRef = adminDb.collection(COLLECTIONS.USERS).doc(targetUserId);
      const txDocRef = adminDb
        .collection(COLLECTIONS.WALLET_TRANSACTIONS)
        .doc(`cashback_${orderId}`);

      const result = await adminDb.runTransaction(async (tx) => {
        const [existingTx, orderSnap, userSnap] = await Promise.all([
          tx.get(txDocRef),
          tx.get(orderRef),
          tx.get(userRef),
        ]);

        if (!orderSnap.exists) {
          throw new Error('ORDER_NOT_FOUND');
        }

        const orderData = orderSnap.data()!;
        if (orderData.customerId !== targetUserId) {
          throw new Error('ORDER_CUSTOMER_MISMATCH');
        }
        if (orderData.status !== 'delivered') {
          throw new Error('ORDER_NOT_DELIVERED');
        }

        if (existingTx.exists || orderData.cashbackRewarded === true) {
          return {
            alreadyProcessed: true,
            balance: Number(userSnap.data()?.walletBalance) || 0,
            cashbackAmount: Number(orderData.cashbackAmount) || 0,
          };
        }

        const orderTotal = Number(orderData.subtotal || orderData.total) || 0;
        if (orderTotal <= 0) {
          throw new Error('INVALID_ORDER_TOTAL');
        }
        const cashbackAmount = Math.max(2, Math.min(25, Math.round(orderTotal * 0.05)));
        const currentBalance = Number(userSnap.data()?.walletBalance) || 0;
        const newBalance = currentBalance + cashbackAmount;

        tx.set(userRef, { walletBalance: newBalance, updatedAt: nowIso }, { merge: true });
        tx.set(
          orderRef,
          { cashbackRewarded: true, cashbackAmount, updatedAt: nowIso },
          { merge: true }
        );
        tx.set(txDocRef, {
          id: txDocRef.id,
          userId: targetUserId,
          orderId,
          type: 'cashback',
          amount: cashbackAmount,
          balanceAfter: newBalance,
          description: `كاش باك توصيل الطلب #${orderData.orderNumber || orderId}`,
          createdAt: nowIso,
        });

        return { alreadyProcessed: false, balance: newBalance, cashbackAmount };
      });

      await writeAuditLog(adminDb, {
        actorUid: decoded.uid,
        actorRole: 'admin',
        action: 'WALLET_CASHBACK_AWARDED',
        targetId: orderId,
        ip: clientIp,
        requestId,
        metadata: {
          targetUserId,
          cashbackAmount: result.cashbackAmount,
          alreadyProcessed: result.alreadyProcessed,
        },
      });

      return res.status(200).json({ ok: true, ...result });
    }

    // 3. Top-up Wallet (Admin only, bounded amount, mandatory client idempotencyKey)
    if (body.action === 'topup') {
      if (!isOwnerAdmin) {
        logSecurityEvent('FORBIDDEN_ACCESS', {
          requestId,
          action: 'wallet_topup',
          uid: decoded.uid,
        });
        return res.status(403).json({ error: SERVER_MESSAGES.FORBIDDEN_ADMIN });
      }
      const targetUserId = body.targetUserId || '';
      const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
      const headerIdemKey = req.headers?.['idempotency-key'];
      const rawIdempotencyKey =
        body.idempotencyKey ||
        (typeof headerIdemKey === 'string' ? headerIdemKey.trim() : '');

      if (!targetUserId || amount <= 0 || amount > 5_000) {
        return res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
      }
      if (!IDEMPOTENCY_KEY_REGEX.test(rawIdempotencyKey)) {
        return res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
      }

      const userRef = adminDb.collection(COLLECTIONS.USERS).doc(targetUserId);
      const txId = `topup_${rawIdempotencyKey}`;
      const txDocRef = adminDb.collection(COLLECTIONS.WALLET_TRANSACTIONS).doc(txId);

      const result = await adminDb.runTransaction(async (tx) => {
        const [existingTx, userSnap] = await Promise.all([
          tx.get(txDocRef),
          tx.get(userRef),
        ]);
        const currentBalance = Number(userSnap.data()?.walletBalance) || 0;

        if (existingTx.exists) {
          return { alreadyProcessed: true, balance: currentBalance };
        }

        const newBalance = currentBalance + amount;

        tx.set(userRef, { walletBalance: newBalance, updatedAt: nowIso }, { merge: true });
        tx.set(txDocRef, {
          id: txId,
          userId: targetUserId,
          type: 'top_up',
          amount,
          balanceAfter: newBalance,
          description: body.description || 'شحن رصيد مكافآت من الإدارة',
          createdAt: nowIso,
        });

        return { alreadyProcessed: false, balance: newBalance };
      });

      await writeAuditLog(adminDb, {
        actorUid: decoded.uid,
        actorRole: 'admin',
        action: 'WALLET_TOPUP',
        targetId: targetUserId,
        ip: clientIp,
        requestId,
        metadata: {
          amount,
          balanceAfter: result.balance,
          alreadyProcessed: result.alreadyProcessed,
        },
      });

      return res.status(200).json({ ok: true, ...result });
    }

    return res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg === 'ORDER_NOT_FOUND') {
      return res.status(404).json({ error: SERVER_MESSAGES.CASHBACK_ORDER_NOT_FOUND });
    }
    if (
      rawMsg === 'ORDER_CUSTOMER_MISMATCH' ||
      rawMsg === 'ORDER_NOT_DELIVERED' ||
      rawMsg === 'INVALID_ORDER_TOTAL'
    ) {
      return res.status(400).json({
        error: SERVER_MESSAGES.CASHBACK_INVALID_STATE,
      });
    }
    const isUnauth = rawMsg.startsWith('UNAUTHORIZED');
    logStructured('ERROR', 'WALLET_ERROR', {
      requestId,
      ip: clientIp,
      code: isUnauth ? 'UNAUTHORIZED' : rawMsg.slice(0, 100),
    });
    return res.status(isUnauth ? 401 : 500).json({
      error: isUnauth
        ? SERVER_MESSAGES.UNAUTHORIZED_GENERIC
        : SERVER_MESSAGES.INTERNAL_SERVER_ERROR,
    });
  }
}
