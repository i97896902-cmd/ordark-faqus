import type { IncomingMessage, ServerResponse } from 'http';
import {
  getAdminServices,
  hasServiceAccountCredentials,
  verifyBearerToken,
  verifyAppCheckToken,
  checkRateLimit,
  verifyOriginAndCors,
  getClientIp,
  getRequestId,
  writeAuditLog,
  logStructured,
} from './_admin.js';
import { createReviewBodySchema, validatePostRequestAndBody } from './_schemas.js';
import { SERVER_MESSAGES } from './_messages.js';
import { COLLECTIONS, sanitizeUserText } from '../shared/index.js';

type NextReq = IncomingMessage & { body?: unknown };
type NextRes = ServerResponse & {
  status: (code: number) => NextRes;
  json: (body: unknown) => void;
};

export default async function handler(req: NextReq, res: NextRes) {
  const clientIp = getClientIp(req);
  const requestId = getRequestId(req, res);

  if (!verifyOriginAndCors(req, res)) {
    res.status(403).json({ error: SERVER_MESSAGES.CSRF_ORIGIN_BLOCKED });
    return;
  }

  const bodyResult = validatePostRequestAndBody(req, res, createReviewBodySchema);
  if (!bodyResult.ok) return;

  const appCheckValid = await verifyAppCheckToken(req, clientIp, requestId);
  if (!appCheckValid) {
    res.status(403).json({ error: SERVER_MESSAGES.APP_CHECK_INVALID });
    return;
  }

  if (!hasServiceAccountCredentials()) {
    res.status(503).json({ error: SERVER_MESSAGES.INTERNAL_SERVER_ERROR });
    return;
  }

  let uid = '';
  try {
    const decoded = await verifyBearerToken(req.headers.authorization, clientIp, requestId);
    uid = decoded.uid;
  } catch {
    res.status(401).json({ error: SERVER_MESSAGES.UNAUTHORIZED_GENERIC });
    return;
  }

  const rateOk = await checkRateLimit(`reviews:${uid}:${clientIp}`, 10, 60_000);
  if (!rateOk) {
    res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
    return;
  }

  const payload = bodyResult.data;

  try {
    const { adminDb } = getAdminServices();
    const orderRef = adminDb.collection(COLLECTIONS.ORDERS).doc(payload.orderId);
    const reviewRef = adminDb.collection(COLLECTIONS.REVIEWS).doc(payload.orderId);

    const createdReview = await adminDb.runTransaction(async (tx) => {
      const [orderSnap, existingReviewSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(reviewRef),
      ]);

      if (!orderSnap.exists) {
        throw new Error('ORDER_NOT_FOUND');
      }
      if (existingReviewSnap.exists) {
        throw new Error('ALREADY_REVIEWED');
      }

      const orderData = orderSnap.data() || {};
      if (orderData.customerId !== uid) {
        throw new Error('FORBIDDEN_ORDER');
      }
      if (orderData.status !== 'delivered') {
        throw new Error('ORDER_NOT_DELIVERED');
      }

      const rawStoreId = String(orderData.storeId || '');
      const storeId =
        (Array.isArray(orderData.storesList) && orderData.storesList[0]?.id) ||
        rawStoreId.split(',')[0]?.trim() ||
        rawStoreId;

      const nowIso = new Date().toISOString();
      const reviewDoc = {
        id: payload.orderId,
        orderId: payload.orderId,
        orderNumber: String(orderData.orderNumber || payload.orderId),
        storeId,
        storeName: String(orderData.storeName || 'متجر اوردارك'),
        customerId: uid,
        customerDisplayName: sanitizeUserText(orderData.customerName, 80) || 'عميل اوردارك',
        rating: payload.rating,
        ...(payload.productRating !== undefined ? { productRating: payload.productRating } : {}),
        ...(payload.deliveryRating !== undefined
          ? { deliveryRating: payload.deliveryRating }
          : {}),
        ...(payload.serviceRating !== undefined ? { serviceRating: payload.serviceRating } : {}),
        ...(payload.comment ? { comment: payload.comment } : {}),
        isHidden: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      tx.set(reviewRef, reviewDoc);
      return reviewDoc;
    });

    // Recompute store average & count after transaction commits
    const storeReviewsSnap = await adminDb
      .collection(COLLECTIONS.REVIEWS)
      .where('storeId', '==', createdReview.storeId)
      .where('isHidden', '==', false)
      .limit(200)
      .get();

    if (!storeReviewsSnap.empty) {
      let sum = 0;
      storeReviewsSnap.forEach((docSnap) => {
        sum += Number(docSnap.data().rating) || 0;
      });
      const count = storeReviewsSnap.size;
      const avg = Math.round((sum / count) * 10) / 10;
      await adminDb
        .collection(COLLECTIONS.STORES)
        .doc(createdReview.storeId)
        .set({ ratingScore: avg, ratingCount: count }, { merge: true });
    }

    await writeAuditLog(adminDb, {
      action: 'ORDER_REVIEW_CREATED',
      actorUid: uid,
      actorRole: 'customer',
      targetId: payload.orderId,
      requestId,
      ip: clientIp,
      metadata: { storeId: createdReview.storeId, rating: createdReview.rating },
    });

    res.status(200).json({ review: createdReview });
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'ORDER_NOT_FOUND') {
      res.status(404).json({ error: SERVER_MESSAGES.ORDER_NOT_FOUND });
      return;
    }
    if (code === 'ALREADY_REVIEWED') {
      res.status(409).json({ error: 'تم تقييم هذا الطلب بالفعل ولا يمكن تقييمه أكثر من مرة.' });
      return;
    }
    if (code === 'FORBIDDEN_ORDER') {
      res.status(403).json({ error: 'غير مصرح لك بتقييم هذا الطلب.' });
      return;
    }
    if (code === 'ORDER_NOT_DELIVERED') {
      res.status(400).json({ error: 'يمكن تقييم الطلب فقط بعد تسليمه للعميل.' });
      return;
    }
    logStructured('ERROR', 'REVIEW_CREATE_ERROR', {
      requestId,
      uid,
      message: code,
    });
    res.status(500).json({ error: SERVER_MESSAGES.INTERNAL_SERVER_ERROR });
  }
}
