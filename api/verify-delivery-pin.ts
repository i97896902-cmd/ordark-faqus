import type { IncomingMessage, ServerResponse } from 'http';
import {
  getAdminServices,
  verifyBearerToken,
  verifyAppCheckToken,
  checkRateLimit,
  verifyDeliveryPinHash,
  verifyOriginAndCors,
  getClientIp,
  getRequestId,
  logSecurityEvent,
  isVerifiedAdmin,
  writeAuditLog,
  logStructured,
} from './_admin';
import { validatePostRequestAndBody, verifyDeliveryPinBodySchema } from './_schemas';
import { SERVER_MESSAGES } from './_messages';
import { COLLECTIONS, ORDER_LIMITS } from '../shared';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse & { status: (code: number) => typeof res; json: (body: unknown) => void }
) {
  const requestId = getRequestId(req, res);

  if (!verifyOriginAndCors(req, res)) {
    return res.status(403).json({ error: SERVER_MESSAGES.CSRF_ORIGIN_BLOCKED });
  }

  const validation = validatePostRequestAndBody(req, res, verifyDeliveryPinBodySchema);
  if (!validation.ok) {
    return;
  }
  const { orderId, pin } = validation.data;

  const clientIp = getClientIp(req);
  if (!(await verifyAppCheckToken(req, clientIp, requestId))) {
    return res.status(403).json({ error: SERVER_MESSAGES.APP_CHECK_INVALID });
  }

  if (!(await checkRateLimit(`verify-pin-ip:${clientIp}`, 10, 60_000))) {
    return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
  }

  try {
    const decoded = await verifyBearerToken(req.headers?.authorization, clientIp, requestId);
    if (!(await checkRateLimit(`verify-pin-uid:${decoded.uid}`, 10, 60_000))) {
      return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
    }

    const { adminDb } = getAdminServices();
    const orderRef = adminDb.collection(COLLECTIONS.ORDERS).doc(orderId);
    const privateRef = adminDb.collection(COLLECTIONS.ORDERS_PRIVATE).doc(orderId);

    const txResult = await adminDb.runTransaction(async (tx) => {
      const [orderSnap, privateSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(privateRef),
      ]);

      if (!orderSnap.exists) {
        return { status: 404 as const, body: { error: SERVER_MESSAGES.ORDER_NOT_FOUND } };
      }

      const orderData = orderSnap.data()!;

      const isOwnerAdmin = isVerifiedAdmin(decoded);
      const isCourierUser =
        decoded.role === 'courier' || Boolean(decoded.courierId);
      const isAssignedCourier =
        isCourierUser &&
        (orderData.courierId === decoded.uid || orderData.courierId === decoded.courierId);

      if (!isOwnerAdmin && !isAssignedCourier) {
        logSecurityEvent('FORBIDDEN_ACCESS', {
          requestId,
          action: 'verify_delivery_pin',
          orderId,
          uid: decoded.uid,
        });
        return {
          status: 403 as const,
          body: { error: SERVER_MESSAGES.FORBIDDEN_DELIVERY_PIN },
        };
      }

      if (orderData.status !== 'out_for_delivery') {
        return {
          status: 400 as const,
          body: {
            error:
              orderData.status === 'delivered'
                ? SERVER_MESSAGES.ORDER_ALREADY_DELIVERED
                : orderData.status === 'cancelled' || orderData.status === 'rejected'
                ? SERVER_MESSAGES.ORDER_CANCELLED_OR_REJECTED
                : SERVER_MESSAGES.ORDER_MUST_BE_OUT_FOR_DELIVERY,
          },
        };
      }

      const privateData = privateSnap.data() || {};
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const lockedUntilMs = privateData.lockedUntil
        ? new Date(String(privateData.lockedUntil)).getTime()
        : 0;

      if (lockedUntilMs && nowMs < lockedUntilMs) {
        logSecurityEvent('PIN_BRUTE_FORCE_BLOCKED', {
          requestId,
          orderId,
          uid: decoded.uid,
          ip: clientIp,
        });
        return {
          status: 429 as const,
          body: { error: SERVER_MESSAGES.PIN_LOCKED },
        };
      }

      const salt = typeof privateData.salt === 'string' ? privateData.salt : '';
      const expectedHash =
        typeof privateData.deliveryPinHash === 'string'
          ? privateData.deliveryPinHash
          : '';

      const isValid = verifyDeliveryPinHash(pin, salt, expectedHash);

      if (!isValid) {
        const prevAttempts =
          lockedUntilMs && nowMs >= lockedUntilMs
            ? 0
            : Number(privateData.pinAttempts) || 0;
        const nextAttempts = prevAttempts + 1;
        const nextLockedUntil =
          nextAttempts >= ORDER_LIMITS.MAX_PIN_ATTEMPTS
            ? new Date(nowMs + ORDER_LIMITS.PIN_LOCKOUT_DURATION_MS).toISOString()
            : null;

        tx.set(
          privateRef,
          {
            orderId,
            pinAttempts: nextAttempts,
            lockedUntil: nextLockedUntil,
            updatedAt: nowIso,
          },
          { merge: true }
        );

        if (nextAttempts >= ORDER_LIMITS.MAX_PIN_ATTEMPTS) {
          logSecurityEvent('PIN_BRUTE_FORCE_BLOCKED', {
            requestId,
            orderId,
            uid: decoded.uid,
            ip: clientIp,
          });
          return {
            status: 429 as const,
            body: { error: SERVER_MESSAGES.PIN_LOCKED },
          };
        }

        return {
          status: 400 as const,
          body: { valid: false, error: SERVER_MESSAGES.PIN_INVALID },
        };
      }

      const prevHistory = Array.isArray(orderData.statusHistory) ? orderData.statusHistory : [];

      tx.update(orderRef, {
        status: 'delivered',
        paymentStatus: 'paid',
        deliveryPinVerified: true,
        deliveryPinVerifiedAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          ...prevHistory,
          {
            status: 'delivered',
            previousStatus: orderData.status,
            timestamp: nowIso,
            note: 'تم التحقق من كود الاستلام وتسليم الطلب بنجاح',
            actor: isOwnerAdmin ? 'admin' : 'courier',
          },
        ],
      });

      tx.set(
        privateRef,
        {
          pinAttempts: 0,
          lockedUntil: null,
          verifiedAt: nowIso,
          verifiedByUid: decoded.uid,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      return {
        status: 200 as const,
        actorRole: isOwnerAdmin ? ('admin' as const) : ('courier' as const),
        body: { ok: true, valid: true },
      };
    });

    if (txResult.status === 200) {
      await writeAuditLog(adminDb, {
        actorUid: decoded.uid,
        actorRole: txResult.actorRole,
        action: 'ORDER_DELIVERY_VERIFIED',
        targetId: orderId,
        ip: clientIp,
        requestId,
      });
    }

    return res.status(txResult.status).json(txResult.body);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    const isUnauth = errMsg.startsWith('UNAUTHORIZED');
    logStructured('ERROR', 'VERIFY_PIN_ERROR', {
      requestId,
      ip: clientIp,
      code: isUnauth ? 'UNAUTHORIZED' : errMsg.slice(0, 100),
    });
    return res.status(isUnauth ? 401 : 500).json({
      error: isUnauth
        ? SERVER_MESSAGES.UNAUTHORIZED_GENERIC
        : SERVER_MESSAGES.INTERNAL_PIN_ERROR,
    });
  }
}
