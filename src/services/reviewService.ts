import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db, isCurrentUserAdmin } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { apiRequest } from '../lib/apiClient';
import { Order, OrderReview } from '../types';
import { COLLECTIONS, sanitizeUserText } from '../../shared';
import { getInstantStores, saveLocalStores, updateStore } from './storeService';

export const REVIEWS_UPDATED_EVENT = 'orderak:reviews-updated';
const REVIEWS_CACHE_KEY = 'orderak_reviews_cache_v1';

export interface StoreRatingStats {
  averageRating: number;
  reviewCount: number;
  productAverage: number;
  deliveryAverage: number;
  serviceAverage: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface CreateOrderReviewInput {
  rating: number;
  productRating?: number;
  deliveryRating?: number;
  serviceRating?: number;
  comment?: string;
}

const memoryReviews = new Map<string, OrderReview>();

function loadPersistedReviews(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(REVIEWS_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      parsed.forEach((item) => {
        if (item && typeof item === 'object' && typeof (item as OrderReview).id === 'string') {
          const rev = item as OrderReview;
          if (!memoryReviews.has(rev.id)) {
            memoryReviews.set(rev.id, rev);
          }
        }
      });
    }
  } catch {
    // ignore storage errors
  }
}

function persistReviewsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(memoryReviews.values()).slice(0, 120);
    localStorage.setItem(REVIEWS_CACHE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function saveReviewInMemory(review: OrderReview): void {
  loadPersistedReviews();
  memoryReviews.set(review.id, review);
  persistReviewsCache();
}

export function clearMemoryReviewsForTests(): void {
  memoryReviews.clear();
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(REVIEWS_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function resolvePrimaryStoreIdForOrder(order: Pick<Order, 'storeId' | 'storesList'>): string {
  const firstFromList = order.storesList?.[0]?.id?.trim();
  if (firstFromList) return firstFromList;
  const raw = (order.storeId || '').split(',')[0]?.trim();
  return raw || order.storeId || 'store-doner-ali';
}

function isValidStarValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function validateReviewInput(input: CreateOrderReviewInput): {
  rating: number;
  productRating?: number;
  deliveryRating?: number;
  serviceRating?: number;
  comment?: string;
} {
  if (!isValidStarValue(input.rating)) {
    throw new Error('يرجى اختيار تقييم عام من 1 إلى 5 نجوم.');
  }

  const optionalRatings: Array<[string, number | undefined]> = [
    ['تقييم جودة المنتجات', input.productRating],
    ['تقييم التوصيل', input.deliveryRating],
    ['تقييم الخدمة', input.serviceRating],
  ];

  for (const [label, val] of optionalRatings) {
    if (val !== undefined && !isValidStarValue(val)) {
      throw new Error(`قيمة ${label} يجب أن تكون بين 1 و5 نجوم.`);
    }
  }

  const cleanComment = sanitizeUserText(input.comment ?? '', 500);
  return {
    rating: input.rating,
    ...(input.productRating !== undefined ? { productRating: input.productRating } : {}),
    ...(input.deliveryRating !== undefined ? { deliveryRating: input.deliveryRating } : {}),
    ...(input.serviceRating !== undefined ? { serviceRating: input.serviceRating } : {}),
    ...(cleanComment ? { comment: cleanComment } : {}),
  };
}

export function calculateStoreRatingStats(reviews: OrderReview[]): StoreRatingStats {
  const visible = reviews.filter((r) => !r.isHidden);
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  if (visible.length === 0) {
    return {
      averageRating: 0,
      reviewCount: 0,
      productAverage: 0,
      deliveryAverage: 0,
      serviceAverage: 0,
      distribution,
    };
  }

  let totalScore = 0;
  let productSum = 0;
  let productCount = 0;
  let deliverySum = 0;
  let deliveryCount = 0;
  let serviceSum = 0;
  let serviceCount = 0;

  for (const rev of visible) {
    const clamped = Math.min(5, Math.max(1, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    totalScore += rev.rating;

    if (typeof rev.productRating === 'number' && rev.productRating >= 1) {
      productSum += rev.productRating;
      productCount += 1;
    }
    if (typeof rev.deliveryRating === 'number' && rev.deliveryRating >= 1) {
      deliverySum += rev.deliveryRating;
      deliveryCount += 1;
    }
    if (typeof rev.serviceRating === 'number' && rev.serviceRating >= 1) {
      serviceSum += rev.serviceRating;
      serviceCount += 1;
    }
  }

  const roundOneDecimal = (num: number) => Math.round(num * 10) / 10;

  return {
    averageRating: roundOneDecimal(totalScore / visible.length),
    reviewCount: visible.length,
    productAverage: productCount > 0 ? roundOneDecimal(productSum / productCount) : 0,
    deliveryAverage: deliveryCount > 0 ? roundOneDecimal(deliverySum / deliveryCount) : 0,
    serviceAverage: serviceCount > 0 ? roundOneDecimal(serviceSum / serviceCount) : 0,
    distribution,
  };
}

function normalizeReviewDoc(id: string, raw: Partial<OrderReview>): OrderReview {
  return {
    id,
    orderId: raw.orderId || id,
    orderNumber: raw.orderNumber || id,
    storeId: raw.storeId || '',
    storeName: raw.storeName || 'متجر اوردارك',
    customerId: raw.customerId || '',
    customerDisplayName: raw.customerDisplayName || 'عميل اوردارك',
    rating: Number(raw.rating) || 5,
    ...(typeof raw.productRating === 'number' ? { productRating: raw.productRating } : {}),
    ...(typeof raw.deliveryRating === 'number' ? { deliveryRating: raw.deliveryRating } : {}),
    ...(typeof raw.serviceRating === 'number' ? { serviceRating: raw.serviceRating } : {}),
    ...(raw.comment ? { comment: raw.comment } : {}),
    isHidden: Boolean(raw.isHidden),
    ...(raw.hiddenReason ? { hiddenReason: raw.hiddenReason } : {}),
    ...(raw.hiddenBy ? { hiddenBy: raw.hiddenBy } : {}),
    ...(raw.hiddenAt ? { hiddenAt: raw.hiddenAt } : {}),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

function sortReviewsNewestFirst(list: OrderReview[]): OrderReview[] {
  return [...list].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function applyStoreStatsToMemory(storeId: string, stats: StoreRatingStats): void {
  const current = getInstantStores();
  const next = current.map((s) =>
    s.id === storeId
      ? {
          ...s,
          ratingScore: stats.reviewCount > 0 ? stats.averageRating : s.ratingScore,
          ratingCount: stats.reviewCount > 0 ? stats.reviewCount : s.ratingCount,
        }
      : s
  );
  saveLocalStores(next);
}

export async function syncStoreRatingStats(
  storeId: string,
  reviewsOverride?: OrderReview[]
): Promise<StoreRatingStats> {
  const reviews = reviewsOverride ?? (await getStoreReviews(storeId));
  const stats = calculateStoreRatingStats(reviews);
  applyStoreStatsToMemory(storeId, stats);

  try {
    if (await isCurrentUserAdmin()) {
      await updateStore(storeId, {
        ratingScore: stats.reviewCount > 0 ? stats.averageRating : 0,
        ratingCount: stats.reviewCount,
      });
    }
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTIONS.STORES}/${storeId}`);
  }

  return stats;
}

export async function getReviewByOrderId(orderId: string): Promise<OrderReview | null> {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return null;

  loadPersistedReviews();

  try {
    const snap = await getDoc(doc(db, COLLECTIONS.REVIEWS, cleanId));
    if (snap.exists()) {
      const normalized = normalizeReviewDoc(snap.id, snap.data() as Partial<OrderReview>);
      saveReviewInMemory(normalized);
      return normalized;
    }
  } catch {
    // Fall back to cached review when offline or guest without direct read
  }

  return memoryReviews.get(cleanId) || null;
}

export async function getStoreReviews(storeId: string): Promise<OrderReview[]> {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId) return [];

  loadPersistedReviews();

  try {
    const q = query(
      collection(db, COLLECTIONS.REVIEWS),
      where('storeId', '==', cleanStoreId),
      where('isHidden', '==', false),
      limit(100)
    );
    const snap = await getDocs(q);
    const remoteList = snap.docs.map((d) => {
      const norm = normalizeReviewDoc(d.id, d.data() as Partial<OrderReview>);
      saveReviewInMemory(norm);
      return norm;
    });
    return sortReviewsNewestFirst(remoteList);
  } catch {
    const cached = Array.from(memoryReviews.values()).filter(
      (r) => r.storeId === cleanStoreId && !r.isHidden
    );
    return sortReviewsNewestFirst(cached);
  }
}

export function subscribeStoreReviews(
  storeId: string,
  onUpdate: (reviews: OrderReview[]) => void
): Unsubscribe {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId) {
    onUpdate([]);
    return () => {};
  }

  loadPersistedReviews();
  const emitCached = () => {
    const cached = Array.from(memoryReviews.values()).filter(
      (r) => r.storeId === cleanStoreId && !r.isHidden
    );
    onUpdate(sortReviewsNewestFirst(cached));
  };

  let unsubSnapshot: Unsubscribe = () => {};
  try {
    const q = query(
      collection(db, COLLECTIONS.REVIEWS),
      where('storeId', '==', cleanStoreId),
      where('isHidden', '==', false),
      limit(100)
    );
    unsubSnapshot = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const norm = normalizeReviewDoc(d.id, d.data() as Partial<OrderReview>);
          saveReviewInMemory(norm);
          return norm;
        });
        onUpdate(sortReviewsNewestFirst(list));
      },
      () => {
        emitCached();
      }
    );
  } catch {
    emitCached();
  }

  const handleUpdated = () => emitCached();
  if (typeof window !== 'undefined') {
    window.addEventListener(REVIEWS_UPDATED_EVENT, handleUpdated);
  }

  return () => {
    unsubSnapshot();
    if (typeof window !== 'undefined') {
      window.removeEventListener(REVIEWS_UPDATED_EVENT, handleUpdated);
    }
  };
}

export async function getAllReviewsAdmin(): Promise<OrderReview[]> {
  loadPersistedReviews();
  try {
    const q = query(collection(db, COLLECTIONS.REVIEWS), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const norm = normalizeReviewDoc(d.id, d.data() as Partial<OrderReview>);
      saveReviewInMemory(norm);
      return norm;
    });
    return sortReviewsNewestFirst(list);
  } catch (error) {
    logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.REVIEWS);
    return sortReviewsNewestFirst(Array.from(memoryReviews.values()));
  }
}

export function subscribeAllReviewsAdmin(
  onUpdate: (reviews: OrderReview[]) => void
): Unsubscribe {
  loadPersistedReviews();
  let unsubSnapshot: Unsubscribe = () => {};
  try {
    const q = query(collection(db, COLLECTIONS.REVIEWS), limit(100));
    unsubSnapshot = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const norm = normalizeReviewDoc(d.id, d.data() as Partial<OrderReview>);
          saveReviewInMemory(norm);
          return norm;
        });
        onUpdate(sortReviewsNewestFirst(list));
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.REVIEWS);
        onUpdate(sortReviewsNewestFirst(Array.from(memoryReviews.values())));
      }
    );
  } catch {
    onUpdate(sortReviewsNewestFirst(Array.from(memoryReviews.values())));
  }

  return () => unsubSnapshot();
}

export async function createOrderReview(
  order: Order,
  input: CreateOrderReviewInput
): Promise<OrderReview> {
  if (order.status !== 'delivered') {
    throw new Error('يمكن تقييم الطلب فقط بعد تأكيد استلامه (تم التسليم).');
  }

  const validated = validateReviewInput(input);
  const existing = await getReviewByOrderId(order.id);
  if (existing) {
    throw new Error('تم تقييم هذا الطلب بالفعل ولا يمكن تقييمه أكثر من مرة.');
  }

  if (auth.currentUser) {
    try {
      const apiRes = await apiRequest<{ review?: OrderReview }>('/api/reviews', {
        method: 'POST',
        timeoutMs: 5000,
        body: {
          orderId: order.id,
          ...validated,
        },
      });
      if (apiRes?.review) {
        const normalized = normalizeReviewDoc(apiRes.review.id || order.id, apiRes.review);
        saveReviewInMemory(normalized);
        await syncStoreRatingStats(normalized.storeId).catch(() => {});
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(REVIEWS_UPDATED_EVENT, { detail: normalized }));
        }
        return normalized;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('مسبق') || msg.includes('بالفعل') || msg.includes('delivered')) {
        throw err;
      }
      // Fallback to direct Firestore Rules-validated write when API Admin SDK is unavailable
    }
  }

  const nowIso = new Date().toISOString();
  const primaryStoreId = resolvePrimaryStoreIdForOrder(order);
  const reviewDoc: OrderReview = stripUndefinedDeep({
    id: order.id,
    orderId: order.id,
    orderNumber: order.orderNumber,
    storeId: primaryStoreId,
    storeName: order.storeName || 'متجر اوردارك',
    customerId: order.customerId,
    customerDisplayName: sanitizeUserText(order.customerName, 80) || 'عميل اوردارك',
    rating: validated.rating,
    ...(validated.productRating !== undefined ? { productRating: validated.productRating } : {}),
    ...(validated.deliveryRating !== undefined ? { deliveryRating: validated.deliveryRating } : {}),
    ...(validated.serviceRating !== undefined ? { serviceRating: validated.serviceRating } : {}),
    ...(validated.comment ? { comment: validated.comment } : {}),
    isHidden: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  try {
    await setDoc(doc(db, COLLECTIONS.REVIEWS, order.id), reviewDoc);
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, `${COLLECTIONS.REVIEWS}/${order.id}`);
    const errCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (errCode.includes('permission-denied') || errCode.includes('already-exists')) {
      const recheck = await getReviewByOrderId(order.id);
      if (recheck) {
        throw new Error('تم تقييم هذا الطلب بالفعل ولا يمكن تقييمه أكثر من مرة.');
      }
      throw new Error('تعذر إرسال التقييم. تأكد من اكتمال تسليم الطلب وحاول مرة أخرى.');
    }
    throw new Error('تعذر حفظ التقييم في قاعدة البيانات. تحقق من الاتصال.');
  }

  saveReviewInMemory(reviewDoc);
  await syncStoreRatingStats(primaryStoreId).catch(() => {});

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REVIEWS_UPDATED_EVENT, { detail: reviewDoc }));
  }

  return reviewDoc;
}

export async function toggleReviewVisibility(
  review: OrderReview,
  isHidden: boolean,
  adminActor: string,
  hiddenReason?: string
): Promise<OrderReview> {
  const nowIso = new Date().toISOString();
  const cleanReason = sanitizeUserText(hiddenReason ?? '', 250);
  const patch: Partial<OrderReview> = stripUndefinedDeep({
    isHidden,
    hiddenReason: isHidden ? cleanReason || 'مخالف لسياسة التقييمات' : '',
    hiddenBy: isHidden ? sanitizeUserText(adminActor, 100) || 'الإدارة' : '',
    hiddenAt: isHidden ? nowIso : '',
    updatedAt: nowIso,
  });

  const updated: OrderReview = {
    ...review,
    ...patch,
    isHidden,
  };

  try {
    await updateDoc(doc(db, COLLECTIONS.REVIEWS, review.id), patch);
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTIONS.REVIEWS}/${review.id}`);
    throw new Error('تعذر تحديث حالة التقييم. تأكد من صلاحيات الأدمن.');
  }

  saveReviewInMemory(updated);
  await syncStoreRatingStats(review.storeId).catch(() => {});

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REVIEWS_UPDATED_EVENT, { detail: updated }));
  }

  return updated;
}
