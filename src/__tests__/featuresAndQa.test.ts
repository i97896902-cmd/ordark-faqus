import { describe, it, expect, beforeEach, vi } from 'vitest';

const inMemoryStore = new Map<string, Record<string, unknown>>();

vi.mock('../firebase/config', () => ({
  auth: { currentUser: null },
  db: {},
  storage: {},
  analytics: null,
  isCurrentUserAdmin: vi.fn(async () => true),
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>(
    'firebase/firestore'
  );
  return {
    ...actual,
    collection: vi.fn((_db, colName: string) => ({ colName })),
    doc: vi.fn((_db, colName: string, id: string) => ({
      colName,
      id,
      path: `${colName}/${id}`,
    })),
    where: vi.fn((field: string, op: string, val: unknown) => ({
      type: 'where',
      field,
      op,
      val,
    })),
    limit: vi.fn((n: number) => ({ type: 'limit', n })),
    orderBy: vi.fn(() => ({ type: 'orderBy' })),
    query: vi.fn((colRef: { colName: string }, ...constraints: unknown[]) => ({
      colName: colRef?.colName || '',
      constraints,
    })),
    getDoc: vi.fn(async (ref: { path: string; id: string }) => {
      const data = inMemoryStore.get(ref.path);
      return {
        id: ref.id,
        exists: () => Boolean(data),
        data: () => (data ? { ...data } : undefined),
      };
    }),
    setDoc: vi.fn(
      async (
        ref: { path: string },
        data: Record<string, unknown>,
        opts?: { merge?: boolean }
      ) => {
        const existing = opts?.merge ? inMemoryStore.get(ref.path) || {} : {};
        inMemoryStore.set(ref.path, { ...existing, ...data });
      }
    ),
    updateDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
      const existing = inMemoryStore.get(ref.path) || {};
      inMemoryStore.set(ref.path, { ...existing, ...data });
    }),
    deleteDoc: vi.fn(async (ref: { path: string }) => {
      inMemoryStore.delete(ref.path);
    }),
    getDocs: vi.fn(
      async (q: {
        colName: string;
        constraints?: Array<{ type: string; field?: string; val?: unknown }>;
      }) => {
        const prefix = `${q.colName}/`;
        const filters = (q.constraints || []).filter((c) => c.type === 'where');
        const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
        for (const [k, v] of inMemoryStore.entries()) {
          if (!k.startsWith(prefix)) continue;
          const matches = filters.every((f) => f.field && v[f.field] === f.val);
          if (matches) {
            const docId = k.slice(prefix.length);
            docs.push({ id: docId, data: () => ({ ...v }) });
          }
        }
        return {
          docs,
          empty: docs.length === 0,
          size: docs.length,
          forEach: (cb: (d: { id: string; data: () => Record<string, unknown> }) => void) =>
            docs.forEach(cb),
        };
      }
    ),
    onSnapshot: vi.fn(() => () => {}),
    increment: vi.fn((n: number) => n),
  };
});

import {
  clearMemoryOrdersForTests,
  createOrder,
  updateOrderStatus,
  verifyOrderDeletionPassword,
} from '../services/orderService';
import {
  confirmOrderAndSetDeliveryFee,
  createDefaultHeroSlide,
  DEFAULT_HERO_SLIDES,
  getInstantHeroSlides,
  normalizeHeroSlides,
  saveHeroSlides,
} from '../services/adminService';
import {
  calculateStoreRatingStats,
  clearMemoryReviewsForTests,
  createOrderReview,
  getReviewByOrderId,
  getStoreReviews,
  toggleReviewVisibility,
  validateReviewInput,
} from '../services/reviewService';
import {
  moveHeroSlideOrder,
  sortHeroSlides,
  validateBannerImageFile,
  validateBannerImageUrl,
  validateBannerLinkUrl,
} from '../services/bannerService';
import {
  buildWhatsAppOrderConfirmationUrl,
  DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE,
  formatEgyptWhatsAppPhone,
  renderWhatsAppConfirmationMessage,
} from '../utils/whatsappMessage';
import { computeTodayAdminStats } from '../pages/admin/hooks/useAdminOrders';
import { isFaqousDeliveryPromoActive } from '../../shared';
import { HeroSlideConfig, Order, OrderReview } from '../types';

function makeLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

function setupBrowserGlobals() {
  const ls = makeLocalStorageStub();
  if (typeof globalThis.window === 'undefined') {
    (globalThis as unknown as { window: Record<string, unknown> }).window = {
      localStorage: ls,
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }
  (globalThis as unknown as { localStorage: Storage }).localStorage = ls as unknown as Storage;
}

function buildSampleOrderInput() {
  return {
    customerId: 'guest-01012345678',
    customerName: 'محمد حسن عبد الرحمن',
    customerPhone: '01012345678',
    deliveryAddress: 'فاقوس - شارع الدروس - بجوار مسجد المجيدي',
    storeId: 'store-doner-ali',
    storeName: 'دونر علي | Doner Ali',
    items: [
      {
        productId: 'p1',
        productName: 'كريب دونر لحم وسط',
        quantity: 2,
        unitPrice: 120,
        totalPrice: 240,
        selectedOptionsSummary: 'صوص تومية + موتزاريلا',
      },
      {
        productId: 'p2',
        productName: 'بطاطس بالجبنة',
        quantity: 1,
        unitPrice: 55,
        totalPrice: 55,
      },
    ],
    subtotal: 295,
    deliveryFee: 0,
    deliveryFeeSetByAdmin: false,
    discount: 0,
    total: 295,
    paymentMethod: 'cash_on_delivery' as const,
    paymentStatus: 'unpaid' as const,
    status: 'new' as const,
  };
}

describe('Orderak QA Suite — Ratings, Dynamic Banners, WhatsApp Confirmation & Core Regressions', () => {
  beforeEach(() => {
    inMemoryStore.clear();
    setupBrowserGlobals();
    clearMemoryOrdersForTests();
    clearMemoryReviewsForTests();
  });

  it('QA 1–5: creates order, delivers it, validates & stores single review, blocks duplicates, and recalculates store averages', async () => {
    // 1. Create new order (delivery fee starts deferred at 0 until Admin sets it)
    const created = await createOrder(buildSampleOrderInput());
    expect(created.status).toBe('new');
    expect(created.deliveryFee).toBe(0);
    expect(created.deliveryFeeSetByAdmin).toBe(false);
    expect(created.total).toBe(295);

    // 2. Admin confirms order and sets delivery fee -> then marks it Delivered
    const accepted = await confirmOrderAndSetDeliveryFee(created.id, 20, {
      fallbackBaseOrder: created,
    });
    expect(accepted?.status).toBe('accepted');
    expect(accepted?.deliveryFee).toBe(20);
    expect(accepted?.deliveryFeeSetByAdmin).toBe(true);
    expect(accepted?.total).toBe(315);

    // Must block review before order reaches Delivered
    await expect(
      createOrderReview(accepted!, { rating: 5, comment: 'قبل التسليم' })
    ).rejects.toThrow(/بعد تأكيد استلامه/);

    // Change status to delivered
    const delivered = await updateOrderStatus(
      created.id,
      'delivered',
      undefined,
      undefined,
      accepted || created,
      true
    );
    expect(delivered?.status).toBe('delivered');

    // 3. Submit full review (overall + sub-ratings + comment)
    expect(() => validateReviewInput({ rating: 6 })).toThrow();
    const submittedReview = await createOrderReview(delivered!, {
      rating: 5,
      productRating: 5,
      deliveryRating: 4,
      serviceRating: 5,
      comment: 'الأكل وصل سخن والمندوب محترم جداً',
    });

    expect(submittedReview.orderId).toBe(created.id);
    expect(submittedReview.storeId).toBe('store-doner-ali');
    expect(submittedReview.rating).toBe(5);
    expect(submittedReview.productRating).toBe(5);
    expect(submittedReview.deliveryRating).toBe(4);
    expect(submittedReview.serviceRating).toBe(5);
    expect(submittedReview.isHidden).toBe(false);

    // 4. Verify retrieval and stats calculation
    const fetched = await getReviewByOrderId(created.id);
    expect(fetched?.id).toBe(created.id);

    const storeReviews = await getStoreReviews('store-doner-ali');
    expect(storeReviews.length).toBeGreaterThanOrEqual(1);

    const statsAfterOne = calculateStoreRatingStats(storeReviews);
    expect(statsAfterOne.averageRating).toBe(5);
    expect(statsAfterOne.reviewCount).toBe(1);

    // 5. Prevent duplicate review on same order
    await expect(
      createOrderReview(delivered!, { rating: 3, comment: 'تقييم مكرر' })
    ).rejects.toThrow(/تم تقييم هذا الطلب بالفعل/);

    // Verify average recalculation & hiding violating review
    const secondReview: OrderReview = {
      id: 'ord-second',
      orderId: 'ord-second',
      orderNumber: 'ORD-9992',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      customerId: 'cust-2',
      customerDisplayName: 'سارة',
      rating: 1,
      productRating: 1,
      deliveryRating: 2,
      serviceRating: 1,
      comment: 'تعليق مخالف',
      isHidden: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const combinedStats = calculateStoreRatingStats([submittedReview, secondReview]);
    expect(combinedStats.averageRating).toBe(3);
    expect(combinedStats.reviewCount).toBe(2);

    const hiddenSecond = await toggleReviewVisibility(
      secondReview,
      true,
      'الأدمن',
      'تقييم مخالف'
    );
    expect(hiddenSecond.isHidden).toBe(true);
    const statsAfterHide = calculateStoreRatingStats([submittedReview, hiddenSecond]);
    expect(statsAfterHide.averageRating).toBe(5);
    expect(statsAfterHide.reviewCount).toBe(1);
  });

  it('QA 6–8: validates banner uploads & URLs (rejecting Base64/XSS), supports CRUD, toggle, and ordering', async () => {
    // 6. Validate file extensions and max 5MB limit
    expect(
      validateBannerImageFile({
        name: 'hero-banner.webp',
        size: 1024 * 500,
        type: 'image/webp',
      }).valid
    ).toBe(true);
    expect(
      validateBannerImageFile({
        name: 'banner.png',
        size: 2 * 1024 * 1024,
        type: 'image/png',
      }).valid
    ).toBe(true);
    expect(
      validateBannerImageFile({
        name: 'payload.svg',
        size: 1024,
        type: 'image/svg+xml',
      }).valid
    ).toBe(false);
    expect(
      validateBannerImageFile({
        name: 'huge.jpg',
        size: 6 * 1024 * 1024,
        type: 'image/jpeg',
      }).valid
    ).toBe(false);

    // 7. Validate Image URLs & Link URLs (no Base64, no javascript:, no // open-redirects)
    expect(validateBannerImageUrl('https://cdn.example.com/banners/main.webp').valid).toBe(true);
    expect(validateBannerImageUrl('/hero/burger-combo.png').valid).toBe(true);
    expect(validateBannerImageUrl('data:image/png;base64,iVBORw0KGgo=').valid).toBe(false);
    expect(validateBannerImageUrl('http://insecure.example.com/img.png').valid).toBe(false);
    expect(validateBannerImageUrl('//evil.example.com/img.png').valid).toBe(false);

    expect(validateBannerLinkUrl('https://orderak-faqous.vercel.app/offers').valid).toBe(true);
    expect(validateBannerLinkUrl('/stores/store-doner-ali').valid).toBe(true);
    expect(validateBannerLinkUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateBannerLinkUrl('//evil.example.com/phish').valid).toBe(false);

    // Strip any accidental Base64 from normalizeHeroSlides
    const newSlide = createDefaultHeroSlide(5);
    const cleaned = normalizeHeroSlides([
      ...DEFAULT_HERO_SLIDES,
      {
        ...newSlide,
        titlePrefix: 'خصم خاص',
        highlight: 'نهاية الأسبوع',
        image: 'data:image/png;base64,AAA',
        mobileImage: 'https://cdn.example.com/mobile-banner.webp',
        linkUrl: 'https://orderak-faqous.vercel.app/offers',
        isActive: false,
      },
    ]);

    expect(cleaned).toHaveLength(DEFAULT_HERO_SLIDES.length + 1);
    const added = cleaned[cleaned.length - 1]!;
    expect(added.image).toBe('/hero/burger-combo.png');
    expect(added.mobileImage).toBe('https://cdn.example.com/mobile-banner.webp');
    expect(added.isActive).toBe(false);

    // 8. Reorder banners up & down and persist
    const reordered = moveHeroSlideOrder(cleaned, added.id, 'up');
    expect(reordered[reordered.length - 2]?.id).toBe(added.id);
    const sorted = sortHeroSlides(reordered);
    expect(sorted.map((s) => s.order)).toEqual([1, 2, 3, 4, 5]);

    await saveHeroSlides(sorted);
    const loadedSlides: HeroSlideConfig[] = getInstantHeroSlides();
    expect(loadedSlides.some((s) => s.id === added.id)).toBe(true);
  });

  it('QA 9–10: builds properly URL-encoded wa.me link with Egyptian 20 format, Arabic names, multiple products, and editable template', () => {
    expect(formatEgyptWhatsAppPhone('01012345678')).toBe('201012345678');
    expect(formatEgyptWhatsAppPhone('٠١١٢٣٤٥٦٧٨٩')).toBe('201123456789');
    expect(formatEgyptWhatsAppPhone('+20 12 3456 7890')).toBe('201234567890');

    const sampleOrder: Order = {
      id: 'ord-wa-1',
      orderNumber: 'ORD-5508',
      customerId: 'cust-1',
      customerName: 'سيف الدين محمود',
      customerPhone: '٠١٠٩٨٧٦٥٤٣٢',
      deliveryAddress: 'فاقوس — المنشية الجديدة — عمارة 14',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      items: [
        {
          productId: 'p1',
          productName: 'دونر دجاج سبايسي',
          quantity: 2,
          unitPrice: 95,
          totalPrice: 190,
          selectedOptionsSummary: 'عيش تورتيلا + ثومية',
        },
        {
          productId: 'p2',
          productName: 'بيبسي كانز',
          quantity: 3,
          unitPrice: 20,
          totalPrice: 60,
        },
      ],
      subtotal: 250,
      deliveryFee: 15,
      deliveryFeeSetByAdmin: true,
      discount: 0,
      total: 265,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      status: 'accepted',
      createdAt: '2026-12-12T12:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
    };

    const rendered = renderWhatsAppConfirmationMessage(
      sampleOrder,
      DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE
    );
    expect(rendered).toContain('مرحباً سيف الدين محمود ❤️');
    expect(rendered).toContain('رقم الطلب: #ORD-5508');
    expect(rendered).toContain('2× دونر دجاج سبايسي (عيش تورتيلا + ثومية)، 3× بيبسي كانز');
    expect(rendered).toContain('إجمالي الطلب: 265 ج.م');
    expect(rendered).toContain('عنوان التوصيل: فاقوس — المنشية الجديدة — عمارة 14');

    const waUrl = buildWhatsAppOrderConfirmationUrl(sampleOrder);
    expect(waUrl).not.toBeNull();
    expect(waUrl!.startsWith('https://wa.me/201098765432?text=')).toBe(true);
    const decoded = decodeURIComponent(waUrl!.split('?text=')[1] || '');
    expect(decoded).toBe(rendered);

    // Custom admin template variable replacement
    const customMsg = renderWhatsAppConfirmationMessage(
      sampleOrder,
      'أهلاً {customer_name} طلبك #{order_id} بقيمة {total_price}'
    );
    expect(customMsg).toBe('أهلاً سيف الدين محمود طلبك #ORD-5508 بقيمة 265 ج.م');
  });

  it('QA 11–12: preserves core business rules (no free-delivery promo, delivery-fee-only today revenue, delete password)', () => {
    expect(isFaqousDeliveryPromoActive()).toBe(false);
    expect(verifyOrderDeletionPassword('15112026')).toBe(true);
    expect(verifyOrderDeletionPassword('00000000')).toBe(false);

    const now = new Date();
    const todayIso = now.toISOString();
    const stats = computeTodayAdminStats(
      [
        {
          id: 'o1',
          orderNumber: 'ORD-1',
          customerId: 'c1',
          customerName: 'عميل 1',
          customerPhone: '01011111111',
          deliveryAddress: 'فاقوس',
          storeId: 's1',
          storeName: 'متجر 1',
          items: [],
          subtotal: 300,
          deliveryFee: 20,
          deliveryFeeSetByAdmin: true,
          discount: 0,
          total: 320,
          paymentMethod: 'cash_on_delivery',
          paymentStatus: 'paid',
          status: 'delivered',
          createdAt: todayIso,
          updatedAt: todayIso,
        },
        {
          id: 'o2',
          orderNumber: 'ORD-2',
          customerId: 'c2',
          customerName: 'عميل 2',
          customerPhone: '01022222222',
          deliveryAddress: 'فاقوس',
          storeId: 's1',
          storeName: 'متجر 1',
          items: [],
          subtotal: 500,
          deliveryFee: 25,
          deliveryFeeSetByAdmin: true,
          discount: 0,
          total: 525,
          paymentMethod: 'cash_on_delivery',
          paymentStatus: 'unpaid',
          status: 'preparing',
          createdAt: todayIso,
          updatedAt: todayIso,
        },
      ],
      now.getTime()
    );

    expect(stats.completedTodayCount).toBe(1);
    expect(stats.todayRevenue).toBe(20); // Delivery fee only from delivered today
  });
});
