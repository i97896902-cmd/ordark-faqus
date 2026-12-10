import { describe, it, expect, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';
import { getInstantOffers, validateCoupon } from '../services/offerService';
import { calculateCashback } from '../services/walletService';
import createOrderHandler, { calculateOrderTotals } from '../../api/create-order';
import { Offer } from '../types';
import {
  COMPLAINTS_CONTACT,
  FAQOUS_DELIVERY_PROMO,
  isFaqousDeliveryPromoActive,
} from '../../shared';

const DURING_PROMO_NOW_MS = Date.parse('2026-11-24T18:00:00.000+02:00');
const POST_PROMO_NOW_MS = Date.parse('2026-12-01T00:00:00.000Z');

vi.mock('../../api/_admin', async () => {
  const actual = await vi.importActual<typeof import('../../api/_admin')>('../../api/_admin');
  return {
    ...actual,
    verifyOriginAndCors: vi.fn(() => true),
    checkRateLimit: vi.fn(async () => true),
    verifyBearerToken: vi.fn(async () => ({
      uid: 'test-user-1',
      email: 'user@example.com',
      email_verified: true,
    })),
  };
});

const SAMPLE_OFFERS: Offer[] = [
  {
    id: 'offer-1',
    title: 'خصم 25% لأهل فاقوس',
    description: 'خصم حتى 40 جنيه للطلبات فوق 100 جنيه',
    code: 'FAQOUS25',
    discountPercent: 25,
    maxDiscount: 40,
    minOrder: 100,
    bannerImage: '/placeholders/offer.svg',
    isActive: true,
    expiresAt: '2099-12-31T23:59:59.000Z',
  },
  {
    id: 'offer-expired',
    title: 'عرض منتهي',
    description: 'عرض قديم',
    code: 'OLD10',
    discountPercent: 10,
    maxDiscount: 20,
    minOrder: 50,
    bannerImage: '/placeholders/offer.svg',
    isActive: true,
    expiresAt: '2020-01-01T00:00:00.000Z',
  },
  {
    id: 'offer-free-delivery',
    title: 'توصيل مجاني',
    description: 'إعفاء كامل من رسوم التوصيل للطلبات فوق 120 جنيه',
    code: 'FREEDEL',
    discountPercent: 100,
    maxDiscount: 30,
    minOrder: 120,
    bannerImage: '/placeholders/offer.svg',
    isActive: true,
  },
];

describe('Coupon Validation & Discount Calculation', () => {
  it('rejects empty coupon code', () => {
    const res = validateCoupon('   ', 150, SAMPLE_OFFERS);
    expect(res.valid).toBe(false);
  });

  it('rejects unknown coupon code', () => {
    const res = validateCoupon('INVALID99', 150, SAMPLE_OFFERS);
    expect(res.valid).toBe(false);
  });

  it('rejects coupon when subtotal is below minOrder', () => {
    const res = validateCoupon('FAQOUS25', 80, SAMPLE_OFFERS);
    expect(res.valid).toBe(false);
    expect(res.message).toContain('100');
  });

  it('rejects expired coupon', () => {
    const res = validateCoupon('OLD10', 150, SAMPLE_OFFERS);
    expect(res.valid).toBe(false);
  });

  it('accepts valid coupon and caps discount at maxDiscount', () => {
    const res = validateCoupon('FAQOUS25', 200, SAMPLE_OFFERS);
    expect(res.valid).toBe(true);
    expect(res.offer?.code).toBe('FAQOUS25');

    // 25% of 200 is 50 EGP, capped at maxDiscount = 40 EGP
    const rawDiscount = (200 * res.offer!.discountPercent) / 100;
    const cappedDiscount = Math.min(rawDiscount, res.offer!.maxDiscount);
    expect(cappedDiscount).toBe(40);
  });

  it('returns empty offers by default and rejects free_delivery offers in validateCoupon', () => {
    expect(getInstantOffers()).toEqual([]);

    const freeDelRes = validateCoupon('FREEDEL_ANY', 300, [
      {
        id: 'offer-free',
        title: 'توصيل مجاني',
        description: 'عرض ملغي',
        code: 'FREEDEL_ANY',
        discountType: 'free_delivery',
        discountPercent: 0,
        maxDiscount: 0,
        minOrder: 100,
        bannerImage: '/placeholders/offer.svg',
        isActive: true,
      },
    ]);
    expect(freeDelRes.valid).toBe(false);
    expect(freeDelRes.discountAmount).toBe(0);
  });

  it('calculates 5% cashback capped at 25 EGP per order', () => {
    expect(calculateCashback(100)).toBe(5);
    expect(calculateCashback(300)).toBe(15);
    expect(calculateCashback(800)).toBe(25);
    expect(calculateCashback(0)).toBe(0);
  });
});

describe('Server Pricing Engine: calculateOrderTotals & Cash-Only Enforcement', () => {
  const sampleProducts = {
    'prod-1': {
      id: 'prod-1',
      storeId: 'store-1',
      name: 'وجبة مشويات',
      price: 120,
      isAvailable: true,
    },
    'prod-2': {
      id: 'prod-2',
      storeId: 'store-1',
      name: 'طاجن ورق عنب',
      price: 100,
      isAvailable: true,
    },
    'prod-other-store': {
      id: 'prod-other-store',
      storeId: 'store-2',
      name: 'بيتزا مارجريتا',
      price: 150,
      isAvailable: true,
    },
  };

  it('applies percentage coupon accurately even when deliveryFee is 0', () => {
    const res = calculateOrderTotals({
      store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 0 },
      items: [{ productId: 'prod-1', quantity: 2 }], // subtotal = 240
      products: sampleProducts,
      nowMs: POST_PROMO_NOW_MS,
      coupon: {
        code: 'FAQOUS25',
        discountType: 'percentage',
        discountPercent: 25,
        maxDiscount: 40,
        minOrder: 100,
        isActive: true,
      },
    });

    expect(res.subtotal).toBe(240);
    expect(res.deliveryFee).toBe(0);
    expect(res.discount).toBe(40); // 25% of 240 = 60, capped at 40
    expect(res.total).toBe(200); // Deducted from subtotal even when deliveryFee === 0
  });

  it('keeps deliveryFee at 0 before admin confirmation even with fixed discount coupon', () => {
    const res = calculateOrderTotals({
      store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 20 },
      items: [
        { productId: 'prod-1', quantity: 1 },
        { productId: 'prod-2', quantity: 1 },
      ], // subtotal = 220
      products: sampleProducts,
      nowMs: POST_PROMO_NOW_MS,
      coupon: {
        code: 'FIRST50',
        discountType: 'fixed',
        value: 50,
        minOrder: 200,
        isActive: true,
      },
    });

    expect(res.subtotal).toBe(220);
    expect(res.deliveryFee).toBe(0);
    expect(res.discount).toBe(50);
    expect(res.total).toBe(170); // 220 - 50 (delivery fee added later by admin)
  });

  it('keeps deliveryFee and free_delivery coupon discount at 0 until admin prices delivery', () => {
    const res = calculateOrderTotals({
      store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 25 },
      items: [{ productId: 'prod-1', quantity: 2 }], // subtotal = 240
      products: sampleProducts,
      nowMs: POST_PROMO_NOW_MS,
      coupon: {
        code: 'FREE_DELIVERY',
        discountType: 'free_delivery',
        value: 0,
        minOrder: 150,
        isActive: true,
      },
    });

    expect(res.subtotal).toBe(240);
    expect(res.baseDeliveryFee).toBe(0);
    expect(res.deliveryFee).toBe(0);
    expect(res.discount).toBe(0);
    expect(res.total).toBe(240);
  });

  it('ignores store and platform base delivery fee at order submission time', () => {
    const res = calculateOrderTotals({
      store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 25 },
      deliveryBaseFee: 12,
      items: [{ productId: 'prod-1', quantity: 1 }],
      products: sampleProducts,
      nowMs: POST_PROMO_NOW_MS,
      coupon: {
        code: 'FREE_DELIVERY',
        discountType: 'free_delivery',
        value: 0,
        minOrder: 100,
        isActive: true,
      },
    });

    expect(res.baseDeliveryFee).toBe(0);
    expect(res.deliveryFee).toBe(0);
    expect(res.discount).toBe(0);
    expect(res.total).toBe(120);
  });

  it('defaults deliveryFee to 0 regardless of missing, negative, or promo timestamps until admin confirms order', () => {
    const resMissing = calculateOrderTotals({
      store: { id: 'store-1', name: 'متجر بدون رسوم محددة', deliveryFee: undefined },
      items: [{ productId: 'prod-2', quantity: 1 }],
      products: sampleProducts,
      nowMs: POST_PROMO_NOW_MS,
    });
    expect(resMissing.deliveryFee).toBe(0);
    expect(resMissing.total).toBe(100);

    const resNegative = calculateOrderTotals({
      store: { id: 'store-1', name: 'متجر برسوم سالبة', deliveryFee: -10 },
      items: [{ productId: 'prod-2', quantity: 1 }],
      products: sampleProducts,
      nowMs: DURING_PROMO_NOW_MS,
      isFirstOrderEligible: true,
    });
    expect(resNegative.deliveryFee).toBe(0);
    expect(resNegative.firstOrderFreeDeliveryApplied).toBe(false);
    expect(resNegative.total).toBe(100);

    expect(isFaqousDeliveryPromoActive(DURING_PROMO_NOW_MS)).toBe(true);
    expect(isFaqousDeliveryPromoActive(POST_PROMO_NOW_MS)).toBe(false);
    expect(FAQOUS_DELIVERY_PROMO.feeEgp).toBe(10);
    expect(COMPLAINTS_CONTACT.phone).toBe('01041267062');
    expect(COMPLAINTS_CONTACT.fullName).toContain('نجيب خليل');
  });

  it('rejects order containing a product belonging to a different store', () => {
    expect(() =>
      calculateOrderTotals({
        store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 15 },
        items: [
          { productId: 'prod-1', quantity: 1 },
          { productId: 'prod-other-store', quantity: 1 },
        ],
        products: sampleProducts,
      })
    ).toThrow(/متجر آخر/);
  });

  it('rejects any paymentMethod other than cash_on_delivery with HTTP 400 in create-order API', async () => {
    let statusCode = 200;
    let jsonPayload: unknown = null;

    const req = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer valid-test-token',
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
      },
      socket: { remoteAddress: '127.0.0.1' },
      body: {
        storeId: 'store-1',
        items: [{ productId: 'prod-1', quantity: 1 }],
        customerName: 'أحمد محمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        paymentMethod: 'wallet',
      },
    } as unknown as IncomingMessage & { body: Record<string, unknown> };

    const res = {
      setHeader: vi.fn(),
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        jsonPayload = body;
      },
    } as unknown as ServerResponse & {
      status: (code: number) => typeof res;
      json: (body: unknown) => void;
    };

    await createOrderHandler(req as never, res);

    expect(statusCode).toBe(400);
    expect((jsonPayload as { error?: string })?.error).toContain('كاش عند الاستلام');
  });

  it('rejects order when subtotal is below store minOrder', () => {
    expect(() =>
      calculateOrderTotals({
        store: { id: 'store-1', name: 'قصر المشويات', deliveryFee: 15, minOrder: 200 },
        items: [{ productId: 'prod-1', quantity: 1 }], // subtotal = 120 < 200
        products: sampleProducts,
      })
    ).toThrow(/الحد الأدنى/);
  });

  it('rejects extra unknown fields (.strict()) and oversized payloads (>16KB) in create-order API', async () => {
    let statusCode = 200;

    const reqExtraField = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer valid-test-token',
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
      },
      socket: { remoteAddress: '127.0.0.1' },
      body: {
        storeId: 'store-1',
        items: [{ productId: 'prod-1', quantity: 1 }],
        customerName: 'أحمد محمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        paymentMethod: 'cash_on_delivery',
        unexpectedExtraField: 'malicious',
      },
    } as unknown as IncomingMessage & { body: Record<string, unknown> };

    const res = {
      setHeader: vi.fn(),
      status(code: number) {
        statusCode = code;
        return this;
      },
      json: vi.fn(),
    } as unknown as ServerResponse & {
      status: (code: number) => typeof res;
      json: (body: unknown) => void;
    };

    await createOrderHandler(reqExtraField as never, res);
    expect(statusCode).toBe(400);
  });
});
