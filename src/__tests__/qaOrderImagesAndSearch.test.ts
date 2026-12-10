import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { INITIAL_STORES, INITIAL_PRODUCTS } from '../data/initialData';
import { normalizeArabicSearch, searchCatalogProducts } from '../utils/productSearch';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';

describe('QA Suite 5: Text-First Catalog (No Product Images), Product Search & Guest Contact', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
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
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ensures all 2167 catalog products have no product images assigned', () => {
    expect(INITIAL_PRODUCTS.length).toBe(2167);

    for (const product of INITIAL_PRODUCTS) {
      expect(product.image ?? '').toBe('');
    }
  });

  it('returns matching food products directly from catalog search (e.g. قشطوطة)', () => {
    const hits = searchCatalogProducts(INITIAL_PRODUCTS, INITIAL_STORES, 'قشطوطة');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.product.name.includes('قشطوطة'))).toBe(true);
    expect(hits[0]?.store).toBeDefined();

    // Handles Arabic hamza / taa marbuta normalization cleanly
    expect(normalizeArabicSearch('قَشْطُوطَة')).toBe(normalizeArabicSearch('قشطوطه'));
    const normalizedHits = searchCatalogProducts(INITIAL_PRODUCTS, INITIAL_STORES, 'قشطوطه');
    expect(normalizedHits.length).toBe(hits.length);
  });

  it('persists and retrieves guest contact info without requiring user login', () => {
    saveGuestContact({
      name: 'أحمد علي',
      phone: '01012345678',
      detailedAddress: 'فاقوس - المنشية الجديدة',
    });

    const saved = getSavedGuestContact();
    expect(saved.name).toBe('أحمد علي');
    expect(saved.phone).toBe('01012345678');
    expect(saved.detailedAddress).toBe('فاقوس - المنشية الجديدة');
  });
});
