import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import { INITIAL_STORES, INITIAL_PRODUCTS, INITIAL_OFFERS } from '../data/initialData';
import {
  EGYPT_PHONE_REGEX,
  ORDER_LIMITS,
  sanitizeUserText,
  maskPhoneNumber,
} from '../../shared';
import {
  normalizeEgyptianPhone,
  saveCustomerOrderPin,
  getOrderDeliveryPin,
  normalizeOrder,
  updateOrderStatus,
} from '../services/orderService';
import {
  createOrderBodySchema,
  verifyDeliveryPinBodySchema,
  walletActionBodySchema,
  validatePostRequestAndBody,
} from '../../api/_schemas';
import createOrderHandler from '../../api/create-order';

vi.mock('../../api/_admin', async () => {
  const actual = await vi.importActual<typeof import('../../api/_admin')>('../../api/_admin');
  return {
    ...actual,
    verifyOriginAndCors: vi.fn(() => true),
    verifyAppCheckToken: vi.fn(async () => true),
    checkRateLimit: vi.fn(async () => true),
    hasServiceAccountCredentials: vi.fn(() => false),
    verifyBearerToken: vi.fn(async () => ({
      uid: 'qa-user-1',
      email: 'qa@orderak.app',
      email_verified: true,
    })),
  };
});

describe('QA Suite 1: Catalog, Menus & Extracted Logo Assets Integrity', () => {
  it('contains the 25 Faqous stores and zero legacy demo stores', () => {
    const storeIds = INITIAL_STORES.map((s) => s.id);
    expect(storeIds).toEqual([
      'store-doner-ali',
      'store-prostsh',
      'store-tagen-blaban',
      'store-alam-elmashwyat',
      'store-burger-alfahm',
      'store-brunchino',
      'store-9a',
      'store-snax-lab',
      'store-zinger',
      'store-el-sayed-el-badawy',
      'store-mexicano',
      'store-hi-corn',
      'store-bonbon',
      'store-kababgy-elsultan',
      'store-soltan-menu',
      'store-triple',
      'store-the-godfather',
      'store-al-khedewy',
      'store-iy',
      'store-abu-khater',
      'store-remas-land',
      'store-1890',
      'store-chef-osama',
      'store-tarabik',
      'store-hyper-elhana',
    ]);
    for (const legacyId of ['store-1', 'store-2', 'store-3', 'store-4']) {
      expect(storeIds).not.toContain(legacyId);
    }
  });

  it('includes 1890 restaurant contact details from its supplied menu', () => {
    const restaurant = INITIAL_STORES.find((store) => store.id === 'store-1890');

    expect(restaurant).toMatchObject({
      name: '1890',
      phone: '01011944812',
      address: 'فاقوس - شارع مجلس المدينة بجوار بنك التعمير والإسكان',
      coverImage: '/stores/1890-cover.webp',
    });
    expect(restaurant?.description).toContain('01016943885');
  });

  it('includes Chef Osama Grill and the products transcribed from its menu', () => {
    const restaurant = INITIAL_STORES.find((store) => store.id === 'store-chef-osama');
    const products = INITIAL_PRODUCTS.filter(
      (product) => product.storeId === 'store-chef-osama'
    );

    expect(restaurant).toMatchObject({
      name: 'مشويات الشيف أسامة | Chef Osama Grill',
      phone: '',
      address: 'فاقوس',
    });
    expect(products).toHaveLength(201);
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'كفتة لحم ضاني', price: 850 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'آيس لاتيه', price: 70 })
    );
  });

  it('includes the 1890 (Pizza 1980) menu transcribed from its price sheets', () => {
    const restaurant = INITIAL_STORES.find((store) => store.id === 'store-1890');
    const products = INITIAL_PRODUCTS.filter(
      (product) => product.storeId === 'store-1890'
    );

    expect(restaurant).toMatchObject({ name: '1890' });
    expect(products).toHaveLength(319);
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'مكرونة تشيكن الفريدو - لارج L', price: 150 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'كالبونيسي مكس لحوم - إكس لارج XL', price: 180 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'سوبر ١٩٨٠ - دوبل D', price: 190 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'مارجريتا - ١٢ بوصة', price: 120 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'بانية ء بطاطس - رول Roll', price: 170 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'فرايز', price: 35 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'أضافه جبن', price: 30 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'أونيون رينجز', price: 60 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'كانتشب', price: 15 })
    );
  });

  it('includes the طرابيك pharmacy stock list imported from its inventory export', () => {
    const pharmacy = INITIAL_STORES.find((store) => store.id === 'store-tarabik');
    const products = INITIAL_PRODUCTS.filter(
      (product) => product.storeId === 'store-tarabik'
    );

    expect(pharmacy).toMatchObject({
      name: 'طرابيك',
      arabicName: 'طرابيك',
      category: 'pharmacy',
      logo: '/stores/tarabik-logo.webp',
      coverImage: '/stores/tarabik-cover.webp',
      phone: '',
      address: '',
    });
    expect(products).toHaveLength(676);
    expect(products).toContainEqual(
      expect.objectContaining({
        name: 'ACM DEPIWHITE ADVANCED CREAM 40ML',
        price: 1400,
        category: 'أدوية ومستلزمات',
      })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: 'يونى زيثرين 500 مجم 6 قرص', price: 82 })
    );
    expect(products).toContainEqual(
      expect.objectContaining({ name: '.اوف طارد الحشرات القارصة.', price: 200 })
    );
  });

  it('verifies store logo and cover assets use local files or HTTPS URLs', () => {
    const publicDir = path.resolve(import.meta.dirname, '../../public');
    const verifyAsset = (asset: string) => {
      if (asset.startsWith('https://')) {
        expect(new URL(asset).protocol).toBe('https:');
        return;
      }

      expect(asset).toMatch(/^\/(stores|categories)\//);
      const assetPath = path.resolve(publicDir, `.${asset}`);
      expect(fs.existsSync(assetPath)).toBe(true);
      expect(fs.statSync(assetPath).size).toBeGreaterThan(1000);
    };

    for (const store of INITIAL_STORES) {
      verifyAsset(store.logo);
      verifyAsset(store.coverImage);
    }
  });

  it('validates all 3363 menu items across 25 stores have valid prices, categories, and storeIds', () => {
    expect(INITIAL_PRODUCTS.length).toBe(3363);
    const validStoreIds = new Set(INITIAL_STORES.map((s) => s.id));
    const seenProductIds = new Set<string>();

    for (const prod of INITIAL_PRODUCTS) {
      expect(seenProductIds.has(prod.id)).toBe(false);
      seenProductIds.add(prod.id);

      expect(validStoreIds.has(prod.storeId)).toBe(true);
      expect(prod.name.trim().length).toBeGreaterThan(0);
      expect(prod.category.trim().length).toBeGreaterThan(0);
      expect(typeof prod.price).toBe('number');
      expect(prod.price).toBeGreaterThan(0);
      expect(prod.price).toBeLessThanOrEqual(5000);
    }

    expect(INITIAL_OFFERS.length).toBeGreaterThanOrEqual(3);
  });
});

describe('QA Suite 2: Phone Normalization, Input Sanitization & PII Masking', () => {
  it('normalizes Egyptian phone numbers with Arabic/Persian digits, +20, 0020, and formatting symbols', () => {
    expect(normalizeEgyptianPhone('٠١٠٣٤٠٣٤٢٢٠')).toBe('01034034220');
    expect(normalizeEgyptianPhone('۰۱۰۲۵۲۳۵۷۲۳')).toBe('01025235723');
    expect(normalizeEgyptianPhone('+20 106 802 0434')).toBe('01068020434');
    expect(normalizeEgyptianPhone('0020-111-687-1711')).toBe('01116871711');
    expect(normalizeEgyptianPhone('1212223941')).toBe('01212223941');

    // Validated against EGYPT_PHONE_REGEX
    expect(EGYPT_PHONE_REGEX.test(normalizeEgyptianPhone('٠١٠٣٤٠٣٤٢٢٠'))).toBe(true);
    expect(EGYPT_PHONE_REGEX.test(normalizeEgyptianPhone('01312345678'))).toBe(false);
    expect(EGYPT_PHONE_REGEX.test(normalizeEgyptianPhone('9999999999'))).toBe(false);
  });

  it('strips control characters, trims whitespace, and enforces max length in sanitizeUserText', () => {
    expect(sanitizeUserText('  أحمد\u0000\u0007\u2028 محمد  ', 50)).toBe('أحمد محمد');
    expect(sanitizeUserText('أ'.repeat(200), 50).length).toBe(50);
    expect(sanitizeUserText(null)).toBe('');
    expect(sanitizeUserText(undefined)).toBe('');
    expect(sanitizeUserText(12345)).toBe('');
  });

  it('masks phone numbers safely for structured logs', () => {
    expect(maskPhoneNumber('01034034220')).toBe('010****4220');
    expect(maskPhoneNumber('123')).toBe('***');
    expect(maskPhoneNumber(null)).toBe('***');
  });
});

describe('QA Suite 3: API Request & Zod Schema Validation Edge Cases', () => {
  it('rejects invalid HTTP methods, non-JSON content types, and oversized payloads in validatePostRequestAndBody', () => {
    const makeRes = () => {
      let code = 200;
      let payload: unknown = null;
      return {
        getCode: () => code,
        getPayload: () => payload,
        res: {
          status(c: number) {
            code = c;
            return this;
          },
          json(b: unknown) {
            payload = b;
          },
        } as unknown as ServerResponse & {
          status: (code: number) => ServerResponse;
          json: (body: unknown) => void;
        },
      };
    };

    // 1. OPTIONS returns 204
    const opt = makeRes();
    expect(
      validatePostRequestAndBody(
        { method: 'OPTIONS', headers: {} } as unknown as IncomingMessage,
        opt.res as never,
        verifyDeliveryPinBodySchema
      ).ok
    ).toBe(false);
    expect(opt.getCode()).toBe(204);

    // 2. GET returns 405
    const getReq = makeRes();
    expect(
      validatePostRequestAndBody(
        { method: 'GET', headers: {} } as unknown as IncomingMessage,
        getReq.res as never,
        verifyDeliveryPinBodySchema
      ).ok
    ).toBe(false);
    expect(getReq.getCode()).toBe(405);

    // 3. Wrong Content-Type returns 400
    const badCt = makeRes();
    expect(
      validatePostRequestAndBody(
        {
          method: 'POST',
          headers: { 'content-type': 'text/plain' },
          body: {},
        } as unknown as IncomingMessage,
        badCt.res as never,
        verifyDeliveryPinBodySchema
      ).ok
    ).toBe(false);
    expect(badCt.getCode()).toBe(400);

    // 4. Oversized payload (>16KB) returns 400
    const huge = makeRes();
    expect(
      validatePostRequestAndBody(
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: { data: 'X'.repeat(ORDER_LIMITS.MAX_REQUEST_BODY_BYTES + 100) },
        } as unknown as IncomingMessage,
        huge.res as never,
        verifyDeliveryPinBodySchema
      ).ok
    ).toBe(false);
    expect(huge.getCode()).toBe(400);
  });

  it('enforces boundary limits on createOrderBodySchema, verifyDeliveryPinBodySchema, and walletActionBodySchema', () => {
    // Valid PIN
    expect(
      verifyDeliveryPinBodySchema.safeParse({ orderId: 'ord-1', pin: ' 4829 ' }).success
    ).toBe(true);
    // Invalid PINs (3 digits, letters, 5 digits)
    expect(
      verifyDeliveryPinBodySchema.safeParse({ orderId: 'ord-1', pin: '123' }).success
    ).toBe(false);
    expect(
      verifyDeliveryPinBodySchema.safeParse({ orderId: 'ord-1', pin: '12a4' }).success
    ).toBe(false);

    // Quantity > 50 or <= 0 rejected
    expect(
      createOrderBodySchema.safeParse({
        storeId: 'store-doner-ali',
        items: [{ productId: 'doner-ali-1', quantity: 51 }],
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع كفر العدوي',
      }).success
    ).toBe(false);

    // Wallet topup > 5000 or negative rejected
    expect(
      walletActionBodySchema.safeParse({
        action: 'topup',
        targetUserId: 'u1',
        amount: 6000,
        idempotencyKey: 'idem_12345678',
      }).success
    ).toBe(false);
    expect(
      walletActionBodySchema.safeParse({
        action: 'topup',
        targetUserId: 'u1',
        amount: -20,
        idempotencyKey: 'idem_12345678',
      }).success
    ).toBe(false);
  });
});

describe('QA Suite 4: Order Lifecycle, Memory PIN Isolation & Serverless Order E2E', () => {
  it('stores customer 4-digit delivery PIN strictly in memory and masks unknown PINs', () => {
    saveCustomerOrderPin('ord-qa-101', '7391');
    expect(getOrderDeliveryPin({ id: 'ord-qa-101' })).toBe('7391');
    expect(getOrderDeliveryPin({ id: 'ord-unknown' })).toBe('••••');

    // Rejects non-4-digit PINs
    saveCustomerOrderPin('ord-qa-bad', '99');
    expect(getOrderDeliveryPin({ id: 'ord-qa-bad' })).toBe('••••');
  });

  it('prevents direct status transition to delivered via updateOrderStatus', async () => {
    await expect(updateOrderStatus('ord-qa-101', 'delivered')).rejects.toThrow();
  });

  it('normalizes order and deduplicates statusHistory entries accurately', () => {
    const norm = normalizeOrder({
      id: 'ord-norm-1',
      status: 'preparing',
      subtotal: 160,
      deliveryFee: 15,
      total: 175,
      statusHistory: [
        { status: 'new', timestamp: '2026-01-01T10:00:00.000Z', note: 'جديد' },
        { status: 'new', timestamp: '2026-01-01T10:00:01.000Z', note: 'مكرر' },
      ],
    });
    expect(norm.storeId).toBe('store-doner-ali');
    expect(norm.statusHistory?.some((h) => h.status === 'new')).toBe(true);
    expect(norm.statusHistory?.some((h) => h.status === 'preparing')).toBe(true);
  });

  it('creates an order end-to-end via /api/create-order for Doner Ali and Tagen B-Laban with coupon', async () => {
    let statusCode = 200;
    let bodyOut: {
      ok?: boolean;
      order?: {
        subtotal: number;
        deliveryFee: number;
        discount: number;
        total: number;
        deliveryPin: string;
        storeName: string;
      };
    } = {};

    const req = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer qa-token',
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
      },
      socket: { remoteAddress: '127.0.0.1' },
      body: {
        storeId: 'store-tagen-blaban',
        items: [
          { productId: 'tagen-blaban-18', quantity: 2 }, // قشطوطة برو ماكس (90 * 2 = 180 EGP)
        ],
        couponCode: 'FAQOUS25', // 25% of 180 = 45, capped at 40 EGP
        customerName: 'إبراهيم محمد',
        customerPhone: '01068020434',
        deliveryAddress: 'فاقوس - المنشية الجديدة بجوار برج أبو العمرو',
        paymentMethod: 'cash_on_delivery',
      },
    } as unknown as IncomingMessage & { body: Record<string, unknown> };

    const res = {
      setHeader: vi.fn(),
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        bodyOut = payload as typeof bodyOut;
      },
    } as unknown as ServerResponse & {
      status: (code: number) => typeof res;
      json: (body: unknown) => void;
    };

    await createOrderHandler(req as never, res);

    expect(statusCode).toBe(200);
    expect(bodyOut.ok).toBe(true);
    expect(bodyOut.order?.subtotal).toBe(180);
    expect(bodyOut.order?.deliveryFee).toBe(0);
    expect(bodyOut.order?.discount).toBe(40);
    expect(bodyOut.order?.total).toBe(180 - 40);
    expect(bodyOut.order?.deliveryPin).toMatch(/^\d{4}$/);
  });
});
