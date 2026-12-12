import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  DiscountRule,
  computeDiscountsAnalytics,
  countAffectedProductsForDiscount,
  getActiveDiscounts,
  getDiscountLifecycleStatus,
  resolveActiveStoreWideDiscount,
  resolveProductDiscount,
  resolveStoreDiscountSummary,
} from '../../shared';
import {
  validateDiscountInput,
  clearMemoryDiscountsForTests,
} from '../services/discountService';
import createOrderHandler, {
  calculateOrderTotals,
  resetCreateOrderMemoryState,
} from '../../api/create-order';

vi.mock('../../api/_admin', async () => {
  const actual = await vi.importActual<typeof import('../../api/_admin')>('../../api/_admin');
  return {
    ...actual,
    verifyOriginAndCors: vi.fn(() => true),
    checkRateLimit: vi.fn(async () => true),
    verifyBearerToken: vi.fn(async () => ({
      uid: 'cust-discount-1',
      email: 'cust@example.com',
      email_verified: true,
    })),
  };
});

const BASE_NOW_MS = Date.parse('2026-12-12T12:00:00.000Z');

const STORE_1 = {
  id: 'store-doner-ali',
  name: 'دونر علي | Doner Ali',
  deliveryFee: 15,
  minOrder: 50,
};

const STORE_2 = {
  id: 'store-pizza-king',
  name: 'بيتزا كينج',
  deliveryFee: 20,
  minOrder: 60,
};

const SAMPLE_PRODUCTS = {
  'prod-shawarma': {
    id: 'prod-shawarma',
    storeId: STORE_1.id,
    name: 'شاورما لحم عربي',
    price: 200,
    isAvailable: true,
  },
  'prod-burger': {
    id: 'prod-burger',
    storeId: STORE_1.id,
    name: 'دبل تشيز برجر',
    price: 150,
    isAvailable: true,
  },
  'prod-cola': {
    id: 'prod-cola',
    storeId: STORE_1.id,
    name: 'مشروب غازي',
    price: 30,
    isAvailable: true,
  },
  'prod-out-of-stock': {
    id: 'prod-out-of-stock',
    storeId: STORE_1.id,
    name: 'وجبة نافدة',
    price: 180,
    isAvailable: false,
  },
  'prod-other-store': {
    id: 'prod-other-store',
    storeId: STORE_2.id,
    name: 'بيتزا سوبريم',
    price: 220,
    isAvailable: true,
  },
};

function makeRule(overrides: Partial<DiscountRule>): DiscountRule {
  return {
    id: 'disc-1',
    title: 'خصم ترويجي',
    scope: 'store',
    storeId: STORE_1.id,
    storeName: STORE_1.name,
    percentage: 20,
    isActive: true,
    createdAt: '2026-12-12T08:00:00.000Z',
    updatedAt: '2026-12-12T08:00:00.000Z',
    ...overrides,
  };
}

describe('Orderak Advanced Discount & Promotions System', () => {
  beforeEach(() => {
    clearMemoryDiscountsForTests();
    resetCreateOrderMemoryState();
  });

  it('Scenario 1: applies 20% restaurant-wide discount to all active products in that store only (200 -> 160)', () => {
    const storeDiscount = makeRule({
      id: 'disc-store-20',
      scope: 'store',
      storeId: STORE_1.id,
      percentage: 20,
    });

    const shawarma = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [storeDiscount], BASE_NOW_MS);
    expect(shawarma.originalPrice).toBe(200);
    expect(shawarma.discountPercent).toBe(20);
    expect(shawarma.finalPrice).toBe(160);
    expect(shawarma.savingsAmount).toBe(40);
    expect(shawarma.appliedDiscount?.id).toBe('disc-store-20');

    const burger = resolveProductDiscount(SAMPLE_PRODUCTS['prod-burger'], [storeDiscount], BASE_NOW_MS);
    expect(burger.finalPrice).toBe(120);
    expect(burger.savingsAmount).toBe(30);

    // Unavailable product must NOT receive discount
    const outOfStock = resolveProductDiscount(
      SAMPLE_PRODUCTS['prod-out-of-stock'],
      [storeDiscount],
      BASE_NOW_MS
    );
    expect(outOfStock.hasDiscount).toBe(false);
    expect(outOfStock.finalPrice).toBe(180);

    // Product in a different store must remain unaffected
    const otherStore = resolveProductDiscount(
      SAMPLE_PRODUCTS['prod-other-store'],
      [storeDiscount],
      BASE_NOW_MS
    );
    expect(otherStore.hasDiscount).toBe(false);
    expect(otherStore.finalPrice).toBe(220);

    expect(
      countAffectedProductsForDiscount(storeDiscount, Object.values(SAMPLE_PRODUCTS))
    ).toBe(3);
  });

  it('Scenario 2: applies 30% individual product discount ONLY to the selected product', () => {
    const prodDiscount = makeRule({
      id: 'disc-prod-30',
      scope: 'product',
      storeId: STORE_1.id,
      productId: 'prod-shawarma',
      productName: 'شاورما لحم عربي',
      percentage: 30,
    });

    const shawarma = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [prodDiscount], BASE_NOW_MS);
    expect(shawarma.originalPrice).toBe(200);
    expect(shawarma.finalPrice).toBe(140);
    expect(shawarma.savingsAmount).toBe(60);
    expect(shawarma.discountPercent).toBe(30);

    const burger = resolveProductDiscount(SAMPLE_PRODUCTS['prod-burger'], [prodDiscount], BASE_NOW_MS);
    expect(burger.hasDiscount).toBe(false);
    expect(burger.finalPrice).toBe(150);
    expect(burger.appliedDiscount).toBeNull();
  });

  it('Scenario 3: supports different independent discounts for multiple products simultaneously', () => {
    const discounts = [
      makeRule({
        id: 'disc-shawarma-15',
        scope: 'product',
        productId: 'prod-shawarma',
        percentage: 15,
      }),
      makeRule({
        id: 'disc-burger-40',
        scope: 'product',
        productId: 'prod-burger',
        percentage: 40,
      }),
    ];

    const shawarma = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], discounts, BASE_NOW_MS);
    const burger = resolveProductDiscount(SAMPLE_PRODUCTS['prod-burger'], discounts, BASE_NOW_MS);
    const cola = resolveProductDiscount(SAMPLE_PRODUCTS['prod-cola'], discounts, BASE_NOW_MS);

    expect(shawarma.finalPrice).toBe(170); // 200 * 0.85
    expect(burger.finalPrice).toBe(90); // 150 * 0.60
    expect(cola.finalPrice).toBe(30); // unchanged
  });

  it('Scenario 4: prevents stacking when store-wide & product-specific overlap — always selects highest percentage only', () => {
    const store20 = makeRule({
      id: 'disc-store-20',
      scope: 'store',
      percentage: 20,
    });
    const prod30 = makeRule({
      id: 'disc-prod-30',
      scope: 'product',
      productId: 'prod-shawarma',
      percentage: 30,
    });

    // Product-specific 30% > Store-wide 20% -> applies 30% ONLY (200 -> 140, NOT 50% -> 100 and NOT chained -> 112)
    const caseA = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [store20, prod30], BASE_NOW_MS);
    expect(caseA.discountPercent).toBe(30);
    expect(caseA.finalPrice).toBe(140);
    expect(caseA.appliedDiscount?.id).toBe('disc-prod-30');

    // Reverse case: Store-wide 35% > Product-specific 15% -> applies 35% ONLY (200 -> 130)
    const store35 = makeRule({
      id: 'disc-store-35',
      scope: 'store',
      percentage: 35,
    });
    const prod15 = makeRule({
      id: 'disc-prod-15',
      scope: 'product',
      productId: 'prod-shawarma',
      percentage: 15,
    });
    const caseB = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [store35, prod15], BASE_NOW_MS);
    expect(caseB.discountPercent).toBe(35);
    expect(caseB.finalPrice).toBe(130);
    expect(caseB.appliedDiscount?.id).toBe('disc-store-35');
  });

  it('Scenario 5: expired discount has status "expired" and stops affecting prices automatically', () => {
    const expiredDiscount = makeRule({
      id: 'disc-expired',
      scope: 'store',
      percentage: 25,
      startsAt: '2026-12-01T00:00:00.000Z',
      endsAt: '2026-12-11T23:59:59.000Z',
    });

    expect(getDiscountLifecycleStatus(expiredDiscount, BASE_NOW_MS)).toBe('expired');
    const resolved = resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [expiredDiscount], BASE_NOW_MS);
    expect(resolved.hasDiscount).toBe(false);
    expect(resolved.finalPrice).toBe(200);
    expect(resolveActiveStoreWideDiscount(STORE_1.id, [expiredDiscount], BASE_NOW_MS)).toBeNull();
  });

  it('Scenario 6: scheduled future discount stays inactive until startsAt, then activates automatically', () => {
    const startsAt = '2026-12-13T10:00:00.000Z';
    const endsAt = '2026-12-20T23:59:59.000Z';
    const scheduledDiscount = makeRule({
      id: 'disc-future',
      scope: 'store',
      percentage: 25,
      startsAt,
      endsAt,
    });

    // Before startsAt
    expect(getDiscountLifecycleStatus(scheduledDiscount, BASE_NOW_MS)).toBe('scheduled');
    const beforeStart = resolveProductDiscount(
      SAMPLE_PRODUCTS['prod-shawarma'],
      [scheduledDiscount],
      BASE_NOW_MS
    );
    expect(beforeStart.hasDiscount).toBe(false);
    expect(beforeStart.finalPrice).toBe(200);

    // At/after startsAt
    const activeMomentMs = Date.parse('2026-12-13T10:00:01.000Z');
    expect(getDiscountLifecycleStatus(scheduledDiscount, activeMomentMs)).toBe('active');
    const afterStart = resolveProductDiscount(
      SAMPLE_PRODUCTS['prod-shawarma'],
      [scheduledDiscount],
      activeMomentMs
    );
    expect(afterStart.hasDiscount).toBe(true);
    expect(afterStart.finalPrice).toBe(150);
  });

  it('Scenario 7: manually disabling a discount immediately stops it and restores original prices', () => {
    const activeRule = makeRule({
      id: 'disc-toggle',
      scope: 'store',
      percentage: 20,
      isActive: true,
    });
    expect(
      resolveProductDiscount(SAMPLE_PRODUCTS['prod-shawarma'], [activeRule], BASE_NOW_MS).finalPrice
    ).toBe(160);

    const disabledRule: DiscountRule = { ...activeRule, isActive: false };
    expect(getDiscountLifecycleStatus(disabledRule, BASE_NOW_MS)).toBe('inactive');
    const afterDisable = resolveProductDiscount(
      SAMPLE_PRODUCTS['prod-shawarma'],
      [disabledRule],
      BASE_NOW_MS
    );
    expect(afterDisable.hasDiscount).toBe(false);
    expect(afterDisable.finalPrice).toBe(200);
  });

  it('Scenario 8 & 9: accurately calculates Cart/Order totals & savings, and past order snapshots stay immutable if discounts change later', () => {
    const store20 = makeRule({
      id: 'disc-store-20',
      title: 'خصم الافتتاح 20%',
      scope: 'store',
      percentage: 20,
    });
    const prod30 = makeRule({
      id: 'disc-prod-30',
      title: 'عرض البرجر 30%',
      scope: 'product',
      productId: 'prod-burger',
      percentage: 30,
    });

    // Place order at T0:
    // prod-shawarma: 200 -> 160 (20% store-wide), qty 2 => 320 (orig 400, saved 80)
    // prod-burger: 150 -> 105 (30% product-specific > 20% store-wide), qty 1 => 105 (orig 150, saved 45)
    const orderResult = calculateOrderTotals({
      store: STORE_1,
      items: [
        { productId: 'prod-shawarma', quantity: 2 },
        { productId: 'prod-burger', quantity: 1 },
      ],
      products: SAMPLE_PRODUCTS,
      discounts: [store20, prod30],
      nowMs: BASE_NOW_MS,
    });

    expect(orderResult.originalSubtotal).toBe(550);
    expect(orderResult.subtotal).toBe(425);
    expect(orderResult.promotionSavings).toBe(125);
    expect(orderResult.total).toBe(425);
    expect(orderResult.appliedDiscountsSummary).toHaveLength(2);

    const shawarmaLine = orderResult.verifiedItems.find((i) => i.productId === 'prod-shawarma')!;
    const burgerLine = orderResult.verifiedItems.find((i) => i.productId === 'prod-burger')!;
    expect(shawarmaLine.originalUnitPrice).toBe(200);
    expect(shawarmaLine.unitPrice).toBe(160);
    expect(shawarmaLine.discountPercent).toBe(20);
    expect(shawarmaLine.discountAmount).toBe(80);
    expect(burgerLine.originalUnitPrice).toBe(150);
    expect(burgerLine.unitPrice).toBe(105);
    expect(burgerLine.discountPercent).toBe(30);
    expect(burgerLine.discountAmount).toBe(45);

    // Freeze snapshot simulating placed Firestore order
    const frozenPlacedOrder = JSON.parse(JSON.stringify(orderResult));

    // Later at T1: admin disables or deletes all discounts; verify new order has 0 savings while placed order snapshot is unchanged
    const newOrderLater = calculateOrderTotals({
      store: STORE_1,
      items: [
        { productId: 'prod-shawarma', quantity: 2 },
        { productId: 'prod-burger', quantity: 1 },
      ],
      products: SAMPLE_PRODUCTS,
      discounts: [],
      nowMs: BASE_NOW_MS + 60_000,
    });
    expect(newOrderLater.subtotal).toBe(550);
    expect(newOrderLater.promotionSavings).toBe(0);
    expect(frozenPlacedOrder.subtotal).toBe(425);
    expect(frozenPlacedOrder.promotionSavings).toBe(125);
    expect(frozenPlacedOrder.verifiedItems[0].unitPrice).toBe(160);
  });

  it('Scenario 10: rejects frontend price/discount tampering in POST /api/create-order and validates discount rules input', async () => {
    // 1. Tampered payload attempting to inject unitPrice / total / discountPercent / promotionSavings is blocked (HTTP 400 strict schema)
    let statusCode = 200;
    let jsonPayload: unknown = null;

    const reqTampered = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer valid-test-token',
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
      },
      socket: { remoteAddress: '127.0.0.1' },
      body: {
        storeId: STORE_1.id,
        items: [{ productId: 'prod-shawarma', quantity: 1 }],
        customerName: 'أحمد محمود',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس - شارع الدروس',
        paymentMethod: 'cash_on_delivery',
        total: 1,
        promotionSavings: 199,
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

    await createOrderHandler(reqTampered as never, res);
    expect(statusCode).toBe(400);
    expect((jsonPayload as { error?: string })?.error).toBeTruthy();

    // 2. Service input validator checks percentage 1..100, required productId, and valid schedule range
    expect(() =>
      validateDiscountInput({
        scope: 'store',
        storeId: STORE_1.id,
        storeName: STORE_1.name,
        percentage: 0,
        isActive: true,
      })
    ).toThrow(/1% و 100%/);

    expect(() =>
      validateDiscountInput({
        scope: 'store',
        storeId: STORE_1.id,
        storeName: STORE_1.name,
        percentage: 120,
        isActive: true,
      })
    ).toThrow(/1% و 100%/);

    expect(() =>
      validateDiscountInput({
        scope: 'product',
        storeId: STORE_1.id,
        storeName: STORE_1.name,
        percentage: 25,
        isActive: true,
      })
    ).toThrow(/اختيار المنتج/);

    expect(() =>
      validateDiscountInput({
        scope: 'store',
        storeId: STORE_1.id,
        storeName: STORE_1.name,
        percentage: 25,
        isActive: true,
        startsAt: '2026-12-20T12:00:00.000Z',
        endsAt: '2026-12-19T12:00:00.000Z',
      })
    ).toThrow(/بعد تاريخ البداية/);
  });

  it('Analytics: computes active/scheduled/expired counts, discounted products count, total granted value, and top discounted products', () => {
    const discounts: DiscountRule[] = [
      makeRule({ id: 'd-active-store', scope: 'store', percentage: 20, isActive: true }),
      makeRule({
        id: 'd-sched',
        scope: 'product',
        productId: 'prod-burger',
        percentage: 25,
        isActive: true,
        startsAt: '2026-12-20T00:00:00.000Z',
      }),
      makeRule({
        id: 'd-exp',
        scope: 'product',
        productId: 'prod-cola',
        percentage: 50,
        isActive: true,
        endsAt: '2026-12-01T00:00:00.000Z',
      }),
      makeRule({
        id: 'd-off',
        scope: 'product',
        productId: 'prod-shawarma',
        percentage: 10,
        isActive: false,
      }),
    ];

    const analytics = computeDiscountsAnalytics(
      discounts,
      Object.values(SAMPLE_PRODUCTS),
      [
        {
          id: 'ord-1',
          storeId: STORE_1.id,
          storeName: STORE_1.name,
          status: 'delivered',
          items: [
            {
              productId: 'prod-shawarma',
              productName: 'شاورما لحم عربي',
              quantity: 2,
              originalUnitPrice: 200,
              unitPrice: 160,
              discountAmount: 80,
              appliedDiscountId: 'd-active-store',
            },
          ],
          promotionSavings: 80,
        },
        {
          id: 'ord-cancelled',
          storeId: STORE_1.id,
          storeName: STORE_1.name,
          status: 'cancelled',
          items: [
            {
              productId: 'prod-burger',
              productName: 'دبل تشيز برجر',
              quantity: 3,
              originalUnitPrice: 150,
              unitPrice: 120,
              discountAmount: 90,
              appliedDiscountId: 'd-active-store',
            },
          ],
          promotionSavings: 90,
        },
      ],
      BASE_NOW_MS
    );

    expect(analytics.activeDiscountsCount).toBe(1);
    expect(analytics.scheduledDiscountsCount).toBe(1);
    expect(analytics.expiredDiscountsCount).toBe(1);
    expect(analytics.inactiveDiscountsCount).toBe(1);
    expect(analytics.discountedProductsCount).toBe(3); // 3 available items in STORE_1
    expect(analytics.totalDiscountValueGranted).toBe(80); // cancelled order excluded
    expect(analytics.topDiscountedProducts[0]?.productId).toBe('prod-shawarma');
    expect(analytics.topDiscountedProducts[0]?.totalSavingsGranted).toBe(80);
  });

  it('Scenario 11: resolves active discounts sorted for Offers/Home display and store summary badges', () => {
    const discounts: DiscountRule[] = [
      makeRule({
        id: 'd-prod-only',
        scope: 'product',
        storeId: ` ${STORE_2.id} `,
        productId: 'prod-other-store',
        productName: 'بيتزا سوبريم',
        percentage: 25,
        isActive: true,
      }),
      makeRule({
        id: 'd-store-15',
        scope: 'store',
        storeId: STORE_1.id,
        percentage: 15,
        isActive: true,
      }),
      makeRule({
        id: 'd-prod-higher',
        scope: 'product',
        storeId: STORE_1.id,
        productId: 'prod-burger',
        productName: 'دبل تشيز برجر',
        percentage: 35,
        isActive: true,
      }),
      makeRule({
        id: 'd-expired',
        scope: 'store',
        storeId: STORE_1.id,
        percentage: 90,
        isActive: true,
        endsAt: '2026-12-01T00:00:00.000Z',
      }),
      makeRule({
        id: 'd-scheduled',
        scope: 'store',
        storeId: STORE_2.id,
        percentage: 50,
        isActive: true,
        startsAt: '2026-12-20T00:00:00.000Z',
      }),
      makeRule({
        id: 'd-inactive',
        scope: 'store',
        storeId: STORE_1.id,
        percentage: 60,
        isActive: false,
      }),
    ];

    const active = getActiveDiscounts(discounts, BASE_NOW_MS);
    expect(active.map((d) => d.id)).toEqual(['d-prod-higher', 'd-prod-only', 'd-store-15']);

    // Store 2 has only product-specific active discount -> "خصم حتى 25%"
    const store2Summary = resolveStoreDiscountSummary(STORE_2.id, discounts, BASE_NOW_MS);
    expect(store2Summary.hasDiscount).toBe(true);
    expect(store2Summary.badgeLabel).toBe('خصم حتى 25%');
    expect(store2Summary.maxPercent).toBe(25);
    expect(store2Summary.storeWideDiscount).toBeNull();
    expect(store2Summary.productDiscountsCount).toBe(1);

    // Store 1 has store-wide 15% + product-specific 35% -> maxPercent is 35 ("خصم حتى 35%")
    const store1Summary = resolveStoreDiscountSummary(` ${STORE_1.id} `, discounts, BASE_NOW_MS);
    expect(store1Summary.hasDiscount).toBe(true);
    expect(store1Summary.badgeLabel).toBe('خصم حتى 35%');
    expect(store1Summary.maxPercent).toBe(35);
    expect(store1Summary.storeWideDiscount?.id).toBe('d-store-15');
    expect(store1Summary.productDiscountsCount).toBe(1);

    // Store without any active discounts returns hasDiscount: false
    const emptySummary = resolveStoreDiscountSummary('store-unknown', discounts, BASE_NOW_MS);
    expect(emptySummary.hasDiscount).toBe(false);
    expect(emptySummary.badgeLabel).toBeNull();
  });
});
