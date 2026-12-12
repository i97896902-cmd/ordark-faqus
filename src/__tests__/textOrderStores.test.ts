import { describe, it, expect } from 'vitest';
import { INITIAL_STORES, INITIAL_PRODUCTS } from '../data/initialData';
import {
  buildTextOrderInput,
  validateTextOrderDraft,
  TEXT_ORDER_MAX_BUDGET,
  TEXT_ORDER_MIN_BUDGET,
} from '../utils/textOrder';

describe('QA Suite 6: Text-Ordering Stores (Free-Text List + Budget)', () => {
  const hyperStore = INITIAL_STORES.find((store) => store.id === 'store-hyper-elhana')!;

  const validDraft = () => ({
    store: hyperStore,
    itemsText: '٢ كيلو أرز وعلبة زيت ١ لتر و٦ بيضات',
    budget: 250,
    customerName: 'إبراهيم محمد',
    customerPhone: '01012345678',
    deliveryAddress: 'شارع الجمهورية - عمارة ٤ - الدور التاني',
  });

  it('includes هايبر الهنا as a supermarket store with no product list', () => {
    expect(hyperStore).toBeDefined();
    expect(hyperStore).toMatchObject({
      name: 'هايبر الهنا',
      arabicName: 'هايبر الهنا',
      category: 'supermarket',
      logo: '/stores/hyper-elhana-logo.webp',
    });
    expect(INITIAL_PRODUCTS.filter((p) => p.storeId === 'store-hyper-elhana')).toHaveLength(0);
  });

  it('serves text ordering for exactly the stores that have no products', () => {
    const storesWithNoProducts = INITIAL_STORES.filter(
      (store) => !INITIAL_PRODUCTS.some((product) => product.storeId === store.id)
    ).map((store) => store.id);

    expect(storesWithNoProducts).toEqual(['store-hyper-elhana']);
  });

  it('builds a custom-errand order from the customer free text and budget', () => {
    const draft = validDraft();
    expect(validateTextOrderDraft(draft)).toBeNull();

    const input = buildTextOrderInput(draft, 'guest-01012345678');

    expect(input).toMatchObject({
      customerId: 'guest-01012345678',
      storeId: 'store-hyper-elhana',
      storeName: 'هايبر الهنا',
      isCustomErrand: true,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      status: 'new',
      deliveryFee: 0,
      deliveryFeeSetByAdmin: false,
      subtotal: 250,
      discount: 0,
      total: 250,
      pickupAddressText: 'هايبر الهنا',
    });
    expect(input.deliveryAddress).toContain('شارع الجمهورية');
    expect(input.items).toHaveLength(1);
    expect(input.items[0]).toMatchObject({
      quantity: 1,
      unitPrice: 250,
      totalPrice: 250,
      customerNotes: '٢ كيلو أرز وعلبة زيت ١ لتر و٦ بيضات',
    });
    expect(input.items[0]?.productName).toContain('هايبر الهنا');
    expect(input.notes).toContain('٢ كيلو أرز');
  });

  it('rejects an empty list, an out-of-range budget, a bad phone and a short address', () => {
    expect(validateTextOrderDraft({ ...validDraft(), itemsText: '  ' })).toMatch(/اكتب تفاصيل طلبك/);
    expect(
      validateTextOrderDraft({ ...validDraft(), budget: TEXT_ORDER_MIN_BUDGET - 1 })
    ).toMatch(/الميزانية/);
    expect(
      validateTextOrderDraft({ ...validDraft(), budget: TEXT_ORDER_MAX_BUDGET + 1 })
    ).toMatch(/الميزانية/);
    expect(
      validateTextOrderDraft({ ...validDraft(), customerPhone: '0123' })
    ).toMatch(/رقم الموبايل/);
    expect(
      validateTextOrderDraft({ ...validDraft(), deliveryAddress: 'بيت' })
    ).toMatch(/عنوان التوصيل/);
  });

  it('normalizes the phone before it reaches the order payload', () => {
    const input = buildTextOrderInput(
      { ...validDraft(), customerPhone: '٠١٠١٢٣٤٥٦٧٨' },
      'guest-01012345678'
    );
    expect(input.customerPhone).toBe('01012345678');
  });
});
