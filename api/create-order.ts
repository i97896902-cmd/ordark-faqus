import type { IncomingMessage, ServerResponse } from 'http';
import crypto from 'crypto';
import {
  getAdminServices,
  hasServiceAccountCredentials,
  verifyBearerToken,
  verifyAppCheckToken,
  checkRateLimit,
  generateSecurePin,
  hashDeliveryPin,
  generatePinSalt,
  verifyOriginAndCors,
  getClientIp,
  getRequestId,
  writeAuditLog,
  logStructured,
} from './_admin';
import { createOrderBodySchema, validatePostRequestAndBody } from './_schemas';
import { SERVER_MESSAGES } from './_messages';
import {
  COLLECTIONS,
  DiscountRule,
  DiscountScope,
  DiscountSummarySnapshot,
  IDEMPOTENCY_KEY_REGEX,
  OPEN_ORDER_STATUSES,
  ORDER_LIMITS,
  OrderStatus,
  resolveProductDiscount,
  roundCurrencyEgp,
  sanitizeUserText,
} from '../shared';
import {
  INITIAL_STORES,
  INITIAL_PRODUCTS,
  INITIAL_OFFERS,
} from '../src/data/initialData';

export interface OrderItemRequest {
  productId: string;
  quantity: number;
}

export interface CreateOrderRequestBody {
  storeId: string;
  items: OrderItemRequest[];
  couponCode?: string;
  deliveryAddress: string;
  deliveryCoordinates?: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    capturedAt?: string;
    consentGranted: true;
  };
  customerName: string;
  customerPhone: string;
  paymentMethod?: 'cash_on_delivery';
  notes?: string;
  idempotencyKey?: string;
}

export interface PricingStoreInput {
  id: string;
  name?: string;
  deliveryFee?: unknown;
  minOrder?: unknown;
}

export interface PricingProductInput {
  id: string;
  storeId: string;
  name?: string;
  price?: number;
  isAvailable?: boolean;
}

export interface PricingCouponInput {
  code: string;
  discountType?: 'percentage' | 'fixed' | 'free_delivery';
  discountPercent?: number;
  value?: number;
  maxDiscount?: number;
  minOrder?: number;
  isActive?: boolean;
  expiresAt?: string;
}

export interface VerifiedOrderItem {
  productId: string;
  productName: string;
  originalUnitPrice: number;
  unitPrice: number;
  totalPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  appliedDiscountId?: string;
  appliedDiscountTitle?: string;
  appliedDiscountScope?: DiscountScope;
  quantity: number;
  storeId: string;
  storeName: string;
}

export interface CalculateOrderTotalsResult {
  verifiedItems: VerifiedOrderItem[];
  originalSubtotal: number;
  subtotal: number;
  baseDeliveryFee: number;
  deliveryFee: number;
  promotionSavings: number;
  discount: number;
  total: number;
  appliedDiscountsSummary: DiscountSummarySnapshot[];
  appliedCouponCode?: string;
  firstOrderFreeDeliveryApplied?: boolean;
}

export const FALLBACK_COUPONS: Record<string, PricingCouponInput> = {
  FAQOUS25: {
    code: 'FAQOUS25',
    discountType: 'percentage',
    value: 25,
    discountPercent: 25,
    maxDiscount: 40,
    minOrder: 100,
    isActive: true,
  },
  FAQOUS20: {
    code: 'FAQOUS20',
    discountType: 'percentage',
    value: 20,
    discountPercent: 20,
    maxDiscount: 40,
    minOrder: 100,
    isActive: true,
  },
  FIRST50: {
    code: 'FIRST50',
    discountType: 'fixed',
    value: 50,
    minOrder: 200,
    isActive: true,
  },
};

/**
 * Pure server-side order pricing and item verification function.
 * Enforces single-store ownership, store minOrder, safe deliveryFee parsing, and coupon discounts.
 */
export function calculateOrderTotals(params: {
  store: PricingStoreInput;
  deliveryBaseFee?: unknown;
  items: OrderItemRequest[];
  products: Map<string, PricingProductInput> | Record<string, PricingProductInput>;
  discounts?: ReadonlyArray<DiscountRule> | null;
  coupon?: PricingCouponInput | null;
  isFirstOrderEligible?: boolean;
  nowMs?: number;
}): CalculateOrderTotalsResult {
  const {
    store,
    items,
    products,
    discounts,
    coupon,
    isFirstOrderEligible: _isFirstOrderEligible = false,
    nowMs = Date.now(),
  } = params;
  const storeId = store.id.trim();
  const storeName = sanitizeUserText(store.name || 'متجر اوردارك', 120);

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > ORDER_LIMITS.MAX_ITEMS_PER_ORDER
  ) {
    throw new Error('بيانات سلة الطلب غير صالحة');
  }

  const getProduct = (id: string): PricingProductInput | undefined => {
    if (products instanceof Map) {
      return products.get(id);
    }
    return products[id];
  };

  let originalSubtotal = 0;
  let subtotal = 0;
  let promotionSavings = 0;
  const appliedDiscountsMap = new Map<string, DiscountSummarySnapshot>();
  const verifiedItems: VerifiedOrderItem[] = [];
  const cumulativeQtyByProduct = new Map<string, number>();

  for (const item of items) {
    if (
      !item ||
      typeof item.productId !== 'string' ||
      !item.productId.trim() ||
      item.productId.length > 80
    ) {
      throw new Error('معرف المنتج غير صالح');
    }
    const cleanProdId = item.productId.trim();
    const prod = getProduct(cleanProdId);
    if (!prod) {
      throw new Error('أحد المنتجات المختارة غير متاح');
    }
    if (prod.storeId !== storeId) {
      throw new Error('لا يمكن إضافة منتجات من متجر آخر في نفس الطلب');
    }
    if (prod.isAvailable === false) {
      throw new Error(`المنتج "${String(prod.name || '')}" نفد حالياً`);
    }

    const rawQty = Math.floor(Number(item.quantity) || 0);
    if (rawQty < 1 || rawQty > ORDER_LIMITS.MAX_QUANTITY_PER_ITEM) {
      throw new Error(
        `الكمية المطلوبة للصنف الواحد يجب أن تكون بين 1 و ${ORDER_LIMITS.MAX_QUANTITY_PER_ITEM}`
      );
    }
    const accumulatedQty = (cumulativeQtyByProduct.get(cleanProdId) || 0) + rawQty;
    if (accumulatedQty > ORDER_LIMITS.MAX_QUANTITY_PER_ITEM) {
      throw new Error(
        `إجمالي الكمية المطلوبة للصنف الواحد لا يمكن أن يتجاوز ${ORDER_LIMITS.MAX_QUANTITY_PER_ITEM}`
      );
    }
    cumulativeQtyByProduct.set(cleanProdId, accumulatedQty);

    const qty = rawQty;
    const resolved = resolveProductDiscount(
      {
        id: prod.id || cleanProdId,
        storeId: prod.storeId,
        name: prod.name,
        price: prod.price,
        isAvailable: prod.isAvailable,
      },
      discounts,
      nowMs
    );

    const originalUnitPrice = resolved.originalPrice;
    const unitPrice = resolved.finalPrice;
    const lineOriginalTotal = roundCurrencyEgp(originalUnitPrice * qty);
    const lineTotal = roundCurrencyEgp(unitPrice * qty);
    const lineDiscountAmount = roundCurrencyEgp(Math.max(0, lineOriginalTotal - lineTotal));

    originalSubtotal = roundCurrencyEgp(originalSubtotal + lineOriginalTotal);
    subtotal = roundCurrencyEgp(subtotal + lineTotal);
    promotionSavings = roundCurrencyEgp(promotionSavings + lineDiscountAmount);

    if (resolved.appliedDiscount && lineDiscountAmount > 0) {
      const rule = resolved.appliedDiscount;
      const existingSnap = appliedDiscountsMap.get(rule.id);
      if (existingSnap) {
        existingSnap.savingsAmount = roundCurrencyEgp(
          existingSnap.savingsAmount + lineDiscountAmount
        );
      } else {
        appliedDiscountsMap.set(rule.id, {
          discountId: rule.id,
          title: rule.title,
          scope: rule.scope,
          percentage: resolved.discountPercent,
          savingsAmount: lineDiscountAmount,
        });
      }
    }

    verifiedItems.push({
      productId: prod.id || cleanProdId,
      productName: sanitizeUserText(prod.name || 'منتج', 120),
      originalUnitPrice,
      unitPrice,
      totalPrice: lineTotal,
      ...(resolved.discountPercent > 0 ? { discountPercent: resolved.discountPercent } : {}),
      ...(lineDiscountAmount > 0 ? { discountAmount: lineDiscountAmount } : {}),
      ...(resolved.appliedDiscount
        ? {
            appliedDiscountId: resolved.appliedDiscount.id,
            appliedDiscountTitle: resolved.appliedDiscount.title,
            appliedDiscountScope: resolved.appliedDiscount.scope,
          }
        : {}),
      quantity: qty,
      storeId,
      storeName,
    });
  }

  const minOrderNum = Number(store.minOrder);
  if (Number.isFinite(minOrderNum) && minOrderNum > 0 && subtotal < minOrderNum) {
    throw new Error(SERVER_MESSAGES.ORDER_BELOW_STORE_MIN(minOrderNum));
  }

  // Delivery fee is intentionally deferred until admin confirms the order.
  const baseDeliveryFee = 0;
  const deliveryFee = 0;
  let discount = 0;
  let productDiscount = 0;
  let appliedCouponCode: string | undefined;

  if (coupon) {
    const isActive = coupon.isActive !== false;
    const notExpired = !coupon.expiresAt || new Date(coupon.expiresAt).getTime() > nowMs;
    const minOrder = Number(coupon.minOrder) || 0;

    if (isActive && notExpired && subtotal >= minOrder) {
      const discountType: 'percentage' | 'fixed' | 'free_delivery' =
        coupon.discountType || 'percentage';

      if (discountType === 'free_delivery') {
        discount = 0;
        appliedCouponCode = coupon.code;
      } else if (discountType === 'fixed') {
        const rawFixed = Math.max(0, Number(coupon.value ?? coupon.discountPercent) || 0);
        const maxCap = Number(coupon.maxDiscount) > 0 ? Number(coupon.maxDiscount) : rawFixed;
        productDiscount = Math.min(subtotal, Math.min(rawFixed, maxCap));
        discount = productDiscount;
        appliedCouponCode = coupon.code;
      } else {
        const pct = Math.max(0, Math.min(100, Number(coupon.discountPercent ?? coupon.value) || 0));
        const rawDisc = Math.round((subtotal * pct) / 100);
        const maxCap = Number(coupon.maxDiscount) > 0 ? Number(coupon.maxDiscount) : rawDisc;
        productDiscount = Math.min(subtotal, Math.min(rawDisc, maxCap));
        discount = productDiscount;
        appliedCouponCode = coupon.code;
      }
    }
  }

  const firstOrderFreeDeliveryApplied = false;
  const total = roundCurrencyEgp(Math.max(0, subtotal - productDiscount));

  return {
    verifiedItems,
    originalSubtotal,
    subtotal,
    baseDeliveryFee,
    deliveryFee,
    promotionSavings,
    discount,
    total,
    appliedDiscountsSummary: Array.from(appliedDiscountsMap.values()),
    appliedCouponCode,
    firstOrderFreeDeliveryApplied,
  };
}

// In-flight mutex and fallback stores to prevent race conditions and enforce
// idempotency and phone binding even when Admin DB is unavailable.
const inFlightUserLocks = new Map<string, Promise<unknown>>();
const memoryIdempotencyCache = new Map<
  string,
  { order: Record<string, unknown>; deliveryPin: string }
>();
const memoryCouponRedemptions = new Set<string>();
const memoryPhoneBindings = new Map<string, string>();
let memoryOrderSeq = 1000;

export function resetCreateOrderMemoryState(): void {
  inFlightUserLocks.clear();
  memoryIdempotencyCache.clear();
  memoryCouponRedemptions.clear();
  memoryPhoneBindings.clear();
  memoryOrderSeq = 1000;
}

async function withUserOrderLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  const previous = inFlightUserLocks.get(lockKey) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  inFlightUserLocks.set(lockKey, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (inFlightUserLocks.get(lockKey) === chained) {
      inFlightUserLocks.delete(lockKey);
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

  const validation = validatePostRequestAndBody(req, res, createOrderBodySchema);
  if (!validation.ok) {
    return;
  }
  const body = validation.data;

  const clientIp = getClientIp(req);
  if (!(await verifyAppCheckToken(req, clientIp, requestId))) {
    return res.status(403).json({ error: SERVER_MESSAGES.APP_CHECK_INVALID });
  }

  if (!(await checkRateLimit(`create-order-ip:${clientIp}`, 15, 60_000))) {
    return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
  }

  try {
    const decoded = await verifyBearerToken(req.headers?.authorization, clientIp, requestId);
    if (!(await checkRateLimit(`create-order-uid:${decoded.uid}`, 10, 60_000))) {
      return res.status(429).json({ error: SERVER_MESSAGES.RATE_LIMITED });
    }

    const storeId = body.storeId;
    const cleanName = body.customerName;
    const cleanPhone = body.customerPhone;
    const cleanAddress = body.deliveryAddress;
    const cleanNotes = body.notes || '';
    const cleanCode = body.couponCode || '';

    const headerIdemKey = req.headers?.['idempotency-key'];
    const rawIdemKey =
      (typeof headerIdemKey === 'string' ? headerIdemKey.trim() : '') ||
      body.idempotencyKey ||
      '';
    const idempotencyKey = IDEMPOTENCY_KEY_REGEX.test(rawIdemKey) ? rawIdemKey : '';

    return await withUserOrderLock(`user:${decoded.uid}`, async () => {
      const idemCacheKey = idempotencyKey ? `${decoded.uid}_${idempotencyKey}` : '';
      if (idemCacheKey && memoryIdempotencyCache.has(idemCacheKey)) {
        const cached = memoryIdempotencyCache.get(idemCacheKey)!;
        return res.status(200).json({
          ok: true,
          idempotentReplay: true,
          persistedOnServer: false,
          order: {
            ...cached.order,
            deliveryPin: cached.deliveryPin,
          },
        });
      }

      const fallbackStore =
        INITIAL_STORES.find((s) => s.id === storeId) ||
        (storeId === 'errand-faqous-special'
          ? {
              id: 'errand-faqous-special',
              name: 'خدمة هاتلي ومرسول اوردارك',
              deliveryFee: 15,
              minOrder: 0,
              status: 'active',
              isOpen: true,
            }
          : null);

      let storeData: Record<string, unknown> | null = fallbackStore
        ? { ...fallbackStore }
        : null;
      let settingsData: Record<string, unknown> = {};
      let userPrivateData: Record<string, unknown> = {};
      const productsMap = new Map<string, PricingProductInput>();

      // Seed productsMap from INITIAL_PRODUCTS first so catalog items are always available
      for (const p of INITIAL_PRODUCTS) {
        productsMap.set(p.id, {
          id: p.id,
          storeId: p.storeId,
          name: p.name,
          price: Number(p.price) || 0,
          isAvailable: p.isAvailable !== false,
        });
      }

      let resolvedCoupon: PricingCouponInput | null = null;
      if (cleanCode) {
        const initialOffer = INITIAL_OFFERS.find(
          (o) => o.code.toUpperCase() === cleanCode.toUpperCase()
        );
        if (initialOffer) {
          resolvedCoupon = {
            code: cleanCode,
            discountType: initialOffer.discountType || 'percentage',
            discountPercent: Number(initialOffer.discountPercent) || 0,
            value: Number(initialOffer.value ?? initialOffer.discountPercent) || 0,
            maxDiscount: Number(initialOffer.maxDiscount) || 0,
            minOrder: Number(initialOffer.minOrder) || 0,
            isActive: initialOffer.isActive !== false,
            expiresAt: initialOffer.expiresAt,
          };
        } else if (FALLBACK_COUPONS[cleanCode]) {
          resolvedCoupon = FALLBACK_COUPONS[cleanCode] ?? null;
        }
      }

      let canUseAdminDb = hasServiceAccountCredentials();
      const activeDiscounts: DiscountRule[] = [];
      if (canUseAdminDb) {
        try {
          const { adminDb } = getAdminServices();
          const [storeSnap, settingsSnap, platformSettingsSnap, userPrivateSnap, discountsSnap] = await Promise.all([
            adminDb.collection(COLLECTIONS.STORES).doc(storeId).get(),
            adminDb.collection(COLLECTIONS.SETTINGS).doc('general').get(),
            adminDb.collection(COLLECTIONS.SETTINGS).doc('platform_settings').get(),
            adminDb.collection(COLLECTIONS.USERS_PRIVATE).doc(decoded.uid).get(),
            adminDb.collection(COLLECTIONS.DISCOUNTS).limit(100).get(),
          ]);

          discountsSnap.forEach((d) => {
            const data = d.data();
            if (data) {
              activeDiscounts.push({ ...(data as DiscountRule), id: d.id });
            }
          });

          if (storeSnap.exists) {
            storeData = storeSnap.data() || storeData;
          }
          settingsData = {
            ...(settingsSnap.data() || {}),
            ...(platformSettingsSnap.data() || {}),
          };
          userPrivateData = userPrivateSnap.data() || {};

          // Enforce max open orders per user and per phone number (7.2.1)
          const [userOrdersSnap, phoneOrdersSnap] = await Promise.all([
            adminDb
              .collection(COLLECTIONS.ORDERS)
              .where('customerId', '==', decoded.uid)
              .limit(25)
              .get(),
            adminDb
              .collection(COLLECTIONS.ORDERS)
              .where('customerPhone', '==', cleanPhone)
              .limit(25)
              .get(),
          ]);

          const openStatusSet = new Set<string>(OPEN_ORDER_STATUSES);
          const activeUserOrders = userOrdersSnap.docs.filter((d) =>
            openStatusSet.has(String(d.data().status || ''))
          );
          const activePhoneOrders = phoneOrdersSnap.docs.filter((d) =>
            openStatusSet.has(String(d.data().status || ''))
          );

          if (
            activeUserOrders.length >= ORDER_LIMITS.MAX_OPEN_ORDERS_PER_USER ||
            activePhoneOrders.length >= ORDER_LIMITS.MAX_OPEN_ORDERS_PER_PHONE
          ) {
            return res.status(400).json({ error: SERVER_MESSAGES.MAX_OPEN_ORDERS_REACHED });
          }

          const uniqueProductIds = Array.from(new Set(body.items.map((i) => i.productId)));
          const productRefs = uniqueProductIds.map((pid) =>
            adminDb.collection(COLLECTIONS.PRODUCTS).doc(pid)
          );
          const productSnaps = await adminDb.getAll(...productRefs);

          for (const snap of productSnaps) {
            if (snap.exists) {
              const d = snap.data()!;
              productsMap.set(snap.id, {
                id: snap.id,
                storeId: String(d.storeId || ''),
                name: String(d.name || 'منتج'),
                price: Number(d.price) || 0,
                isAvailable: d.isAvailable !== false,
              });
            }
          }

          if (cleanCode) {
            const offersSnap = await adminDb
              .collection(COLLECTIONS.OFFERS)
              .where('code', '==', cleanCode)
              .limit(1)
              .get();

            if (!offersSnap.empty) {
              const offerDoc = offersSnap.docs[0]!.data();
              const rawType = offerDoc.discountType;
              if (rawType !== 'free_delivery') {
                const discountType: 'percentage' | 'fixed' =
                  rawType === 'fixed' ? 'fixed' : 'percentage';

                resolvedCoupon = {
                  code: cleanCode,
                  discountType,
                  discountPercent: Number(offerDoc.discountPercent) || 0,
                  value: Number(offerDoc.value ?? offerDoc.discountPercent) || 0,
                  maxDiscount: Number(offerDoc.maxDiscount) || 0,
                  minOrder: Number(offerDoc.minOrder) || 0,
                  isActive: Boolean(offerDoc.isActive),
                  expiresAt:
                    typeof offerDoc.expiresAt === 'string' ? offerDoc.expiresAt : undefined,
                };
              }
            }
          }
        } catch {
          canUseAdminDb = false;
        }
      }

      if (!storeData) {
        return res.status(404).json({ error: SERVER_MESSAGES.STORE_NOT_FOUND });
      }
      if (
        storeData.status === 'closed' ||
        storeData.status === 'suspended' ||
        storeData.isOpen === false
      ) {
        return res.status(400).json({ error: SERVER_MESSAGES.STORE_CLOSED });
      }

      // Calculate totals via pure pricing function (includes store minOrder check)
      let pricing: CalculateOrderTotalsResult;
      try {
        pricing = calculateOrderTotals({
          deliveryBaseFee: settingsData.deliveryBaseFee,
          store: {
            id: storeId,
            name: String(storeData.name || 'متجر اوردارك'),
            deliveryFee: storeData.deliveryFee,
            minOrder: storeData.minOrder,
          },
          items: body.items,
          products: productsMap,
          discounts: activeDiscounts,
          coupon: resolvedCoupon,
        });
      } catch (validationErr) {
        const msg =
          validationErr instanceof Error
            ? validationErr.message
            : SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR;
        return res.status(400).json({ error: msg });
      }

      // Enforce maximum cash order total from settings (7.2.1)
      const maxOrderTotal =
        Number(settingsData.maxOrderTotalEgp) > 0
          ? Number(settingsData.maxOrderTotalEgp)
          : ORDER_LIMITS.DEFAULT_MAX_ORDER_TOTAL_EGP;

      if (pricing.total > maxOrderTotal) {
        return res
          .status(400)
          .json({ error: SERVER_MESSAGES.ORDER_EXCEEDS_MAX_CASH(maxOrderTotal) });
      }

      const nowIso = new Date().toISOString();
      const orderId = crypto.randomUUID();
      const year = new Date().getFullYear();

      // Determine initial status based on user trust strikes (7.2.3)
      const userStrikes = Number(userPrivateData.strikes) || 0;
      const initialStatus: OrderStatus =
        userStrikes >= ORDER_LIMITS.STRIKES_THRESHOLD_FOR_REVIEW ? 'under_review' : 'new';

      const plainPin = generateSecurePin();
      const pinSalt = generatePinSalt();
      const deliveryPinHash = hashDeliveryPin(plainPin, pinSalt);

      const safeDeliveryCoords =
        body.deliveryCoordinates && body.deliveryCoordinates.consentGranted === true
          ? {
              lat: Number(body.deliveryCoordinates.lat.toFixed(6)),
              lng: Number(body.deliveryCoordinates.lng.toFixed(6)),
              accuracyMeters:
                typeof body.deliveryCoordinates.accuracyMeters === 'number'
                  ? Math.round(body.deliveryCoordinates.accuracyMeters)
                  : 25,
              capturedAt: body.deliveryCoordinates.capturedAt || nowIso,
              consentGranted: true as const,
            }
          : undefined;

      const buildOrderDocument = (orderNumber: string) => ({
        id: orderId,
        orderNumber,
        customerId: decoded.uid,
        customerName: cleanName,
        customerPhone: cleanPhone,
        deliveryAddress: cleanAddress,
        ...(safeDeliveryCoords ? { deliveryCoordinates: safeDeliveryCoords } : {}),
        storeId,
        storeName: sanitizeUserText(String(storeData.name || 'متجر اوردارك'), 120),
        items: pricing.verifiedItems,
        originalSubtotal: pricing.originalSubtotal,
        subtotal: pricing.subtotal,
        deliveryFee: 0,
        deliveryFeeSetByAdmin: false,
        promotionSavings: pricing.promotionSavings,
        discount: pricing.discount,
        total: pricing.total,
        ...(pricing.appliedDiscountsSummary.length > 0
          ? { appliedDiscountsSummary: pricing.appliedDiscountsSummary }
          : {}),
        ...(pricing.appliedCouponCode ? { couponCode: pricing.appliedCouponCode } : {}),
        paymentMethod: 'cash_on_delivery' as const,
        paymentStatus: 'unpaid' as const,
        status: initialStatus,
        statusHistory: [
          {
            status: initialStatus,
            timestamp: nowIso,
            note:
              initialStatus === 'under_review'
                ? 'الطلب قيد المراجعة والتأكيد من الإدارة قبل الإرسال للمتجر'
                : 'تم تسجيل الطلب بنجاح وبانتظار مراجعة الإدارة',
            actor: 'customer',
          },
        ],
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (canUseAdminDb) {
        try {
          const { adminDb } = getAdminServices();
          const counterRef = adminDb.collection(COLLECTIONS.COUNTERS).doc('orders');
          const orderRef = adminDb.collection(COLLECTIONS.ORDERS).doc(orderId);
          const privateOrderRef = adminDb.collection(COLLECTIONS.ORDERS_PRIVATE).doc(orderId);
          const phoneRegistryRef = adminDb.collection(COLLECTIONS.PHONE_REGISTRY).doc(cleanPhone);
          const customerProfileRef = adminDb.collection(COLLECTIONS.CUSTOMER_PROFILES).doc(cleanPhone);
          const redemptionRef = pricing.appliedCouponCode
            ? adminDb
                .collection(COLLECTIONS.COUPON_REDEMPTIONS)
                .doc(`${decoded.uid}_${pricing.appliedCouponCode}`)
            : null;
          const idempotencyRef = idempotencyKey
            ? adminDb
                .collection(COLLECTIONS.ORDER_IDEMPOTENCY)
                .doc(`${decoded.uid}_${idempotencyKey}`)
            : null;

          const txOutcome = await adminDb.runTransaction(async (tx) => {
            const [counterSnap, phoneRegSnap, customerProfileSnap, redemptionSnap, idemSnap] = await Promise.all([
              tx.get(counterRef),
              tx.get(phoneRegistryRef),
              tx.get(customerProfileRef),
              redemptionRef ? tx.get(redemptionRef) : Promise.resolve(null),
              idempotencyRef ? tx.get(idempotencyRef) : Promise.resolve(null),
            ]);

            if (idemSnap && idemSnap.exists) {
              const existingData = idemSnap.data()!;
              return {
                idempotentReplay: true,
                order: existingData.orderSnapshot as Record<string, unknown>,
                deliveryPin: String(existingData.deliveryPin || ''),
              };
            }

            if (phoneRegSnap.exists) {
              const boundUid = phoneRegSnap.data()?.uid;
              if (boundUid && boundUid !== decoded.uid) {
                throw new Error('PHONE_ALREADY_BOUND');
              }
            }

            if (pricing.appliedCouponCode === 'FIRST50' && redemptionSnap?.exists) {
              throw new Error('COUPON_ALREADY_USED');
            }

            const lastSeq = Number(counterSnap.data()?.lastSeq) || 1000;
            const nextSeq = lastSeq + 1;
            const orderNumber = `ORDK-${year}-${nextSeq}`;
            const newOrderDoc = buildOrderDocument(orderNumber);

            tx.set(counterRef, { lastSeq: nextSeq, updatedAt: nowIso }, { merge: true });
            tx.set(orderRef, newOrderDoc);
            tx.set(privateOrderRef, {
              orderId,
              customerId: decoded.uid,
              salt: pinSalt,
              deliveryPinHash,
              customerPinView: plainPin,
              pinAttempts: 0,
              lockedUntil: null,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            tx.set(
              phoneRegistryRef,
              {
                phone: cleanPhone,
                uid: decoded.uid,
                updatedAt: nowIso,
              },
              { merge: true }
            );

            const prevProfile = customerProfileSnap.exists ? customerProfileSnap.data() : undefined;
            const prevOrdersCount = Math.max(0, Number(prevProfile?.ordersCount) || 0);
            const prevTotalSpent = Math.max(0, Number(prevProfile?.totalSpent) || 0);
            const existingGps = prevProfile?.gpsLocation;
            tx.set(
              customerProfileRef,
              {
                phone: cleanPhone,
                name: cleanName,
                address: cleanAddress,
                ...(safeDeliveryCoords
                  ? {
                      gpsLocation: safeDeliveryCoords,
                      locationConsentGranted: true,
                    }
                  : existingGps
                  ? {
                      gpsLocation: existingGps,
                      locationConsentGranted: true,
                    }
                  : {
                      locationConsentGranted: false,
                    }),
                ordersCount: prevOrdersCount + 1,
                totalSpent: Math.round((prevTotalSpent + pricing.total) * 100) / 100,
                lastOrderAt: nowIso,
                lastOrderId: orderId,
                lastOrderNumber: orderNumber,
                createdAt:
                  typeof prevProfile?.createdAt === 'string' ? prevProfile.createdAt : nowIso,
                updatedAt: nowIso,
              },
              { merge: true }
            );

            if (redemptionRef && pricing.appliedCouponCode) {
              tx.set(
                redemptionRef,
                {
                  uid: decoded.uid,
                  couponCode: pricing.appliedCouponCode,
                  orderId,
                  redeemedAt: nowIso,
                },
                { merge: true }
              );
            }

            if (idempotencyRef) {
              tx.set(idempotencyRef, {
                uid: decoded.uid,
                idempotencyKey,
                orderId,
                orderSnapshot: newOrderDoc,
                deliveryPin: plainPin,
                createdAt: nowIso,
              });
            }

            return {
              idempotentReplay: false,
              order: newOrderDoc,
              deliveryPin: plainPin,
            };
          });

          if (!txOutcome.idempotentReplay) {
            await writeAuditLog(adminDb, {
              actorUid: decoded.uid,
              actorRole: 'customer',
              action: 'ORDER_CREATED',
              targetId: String(txOutcome.order.id),
              ip: clientIp,
              requestId,
              metadata: {
                storeId,
                total: pricing.total,
                status: initialStatus,
                customerPhone: cleanPhone,
              },
            });
          }

          if (idemCacheKey) {
            memoryIdempotencyCache.set(idemCacheKey, {
              order: txOutcome.order,
              deliveryPin: txOutcome.deliveryPin,
            });
          }

          return res.status(200).json({
            ok: true,
            idempotentReplay: txOutcome.idempotentReplay,
            persistedOnServer: true,
            order: {
              ...txOutcome.order,
              deliveryPin: txOutcome.deliveryPin,
            },
          });
        } catch (txErr) {
          const txMsg = txErr instanceof Error ? txErr.message : '';
          if (txMsg === 'COUPON_ALREADY_USED' || txMsg === 'PHONE_ALREADY_BOUND') {
            throw txErr;
          }
          // Fall through to stateless server response if Admin SDK lacks Firestore credentials
        }
      }

      // Enforce phone binding, one-time FIRST50 redemption, and idempotency in fallback mode
      const existingBoundUid = memoryPhoneBindings.get(cleanPhone);
      if (existingBoundUid && existingBoundUid !== decoded.uid) {
        throw new Error('PHONE_ALREADY_BOUND');
      }

      const redemptionKey = pricing.appliedCouponCode
        ? `${decoded.uid}_${pricing.appliedCouponCode}`
        : '';
      if (
        pricing.appliedCouponCode === 'FIRST50' &&
        redemptionKey &&
        memoryCouponRedemptions.has(redemptionKey)
      ) {
        throw new Error('COUPON_ALREADY_USED');
      }

      memoryOrderSeq += 1;
      const fallbackOrderNumber = `ORDK-${year}-${memoryOrderSeq}`;
      const verifiedOrderDoc = buildOrderDocument(fallbackOrderNumber);

      memoryPhoneBindings.set(cleanPhone, decoded.uid);
      if (redemptionKey) {
        memoryCouponRedemptions.add(redemptionKey);
      }
      if (idemCacheKey) {
        memoryIdempotencyCache.set(idemCacheKey, {
          order: verifiedOrderDoc,
          deliveryPin: plainPin,
        });
      }

      return res.status(200).json({
        ok: true,
        idempotentReplay: false,
        persistedOnServer: false,
        order: {
          ...verifiedOrderDoc,
          deliveryPin: plainPin,
        },
      });
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    if (errMsg === 'COUPON_ALREADY_USED') {
      return res.status(400).json({ error: SERVER_MESSAGES.COUPON_FIRST50_USED });
    }
    if (errMsg === 'PHONE_ALREADY_BOUND') {
      return res.status(400).json({ error: SERVER_MESSAGES.PHONE_ALREADY_BOUND });
    }
    const isUnauth = errMsg.startsWith('UNAUTHORIZED');
    logStructured('ERROR', 'CREATE_ORDER_ERROR', {
      requestId,
      ip: clientIp,
      code: isUnauth ? 'UNAUTHORIZED' : errMsg.slice(0, 100),
    });
    return res.status(isUnauth ? 401 : 500).json({
      error: isUnauth
        ? SERVER_MESSAGES.UNAUTHORIZED_ORDER
        : SERVER_MESSAGES.INTERNAL_ORDER_ERROR,
    });
  }
}
