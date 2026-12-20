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
} from './_admin.js';
import { SERVER_MESSAGES } from './_messages.js';
import { COLLECTIONS, sanitizeUserText } from '../shared/index.js';

/**
 * GET /api/order-pin?orderId=<id>
 * Returns the 4-digit delivery PIN strictly to the authenticated customer who owns the active order.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse & { status: (code: number) => typeof res; json: (body: unknown) => void }
) {
  const requestId = getRequestId(req, res);

  if (!verifyOriginAndCors(req, res)) {
    return res.status(403).json({ error: SERVER_MESSAGES.CSRF_ORIGIN_BLOCKED });
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).json({});
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: SERVER_MESSAGES.METHOD_NOT_ALLOWED });
  }

  const clientIp = getClientIp(req);
  if (!(await verifyAppCheckToken(req, clientIp, requestId))) {
    return res.status(403).json({ error: SERVER_MESSAGES.APP_CHECK_INVALID });
  }

  if (!(await checkRateLimit(`order-pin-ip:${clientIp}`, 20, 60_000))) {
    return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
  }

  try {
    const decoded = await verifyBearerToken(req.headers?.authorization, clientIp, requestId);
    if (!(await checkRateLimit(`order-pin-uid:${decoded.uid}`, 15, 60_000))) {
      return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
    }
    const urlObj = new URL(req.url || '', 'http://localhost');
    const orderId = sanitizeUserText(urlObj.searchParams.get('orderId') || '', 80);

    if (!orderId) {
      return res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
    }

    const { adminDb } = getAdminServices();
    const [orderSnap, privateSnap] = await Promise.all([
      adminDb.collection(COLLECTIONS.ORDERS).doc(orderId).get(),
      adminDb.collection(COLLECTIONS.ORDERS_PRIVATE).doc(orderId).get(),
    ]);

    if (!orderSnap.exists) {
      return res.status(404).json({ error: SERVER_MESSAGES.ORDER_NOT_FOUND });
    }

    const orderData = orderSnap.data()!;
    if (orderData.customerId !== decoded.uid) {
      logSecurityEvent('FORBIDDEN_ACCESS', {
        requestId,
        action: 'get_order_pin',
        orderId,
        uid: decoded.uid,
      });
      return res.status(403).json({ error: SERVER_MESSAGES.UNAUTHORIZED_GENERIC });
    }

    const pin = String(privateSnap.data()?.customerPinView || '');
    return res.status(200).json({ ok: true, orderId, deliveryPin: pin });
  } catch (err) {
    const isUnauth = err instanceof Error && err.message.startsWith('UNAUTHORIZED');
    return res.status(isUnauth ? 401 : 500).json({
      error: isUnauth
        ? SERVER_MESSAGES.UNAUTHORIZED_GENERIC
        : SERVER_MESSAGES.INTERNAL_SERVER_ERROR,
    });
  }
}
