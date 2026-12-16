import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Regression tests for the "every restaurant disappeared from the discount offers" bug.
 *
 * The discounts list lives in a module-level Map plus a localStorage cache. When a read of
 * the collection failed (offline, quota, permission), the app treated "I could not read"
 * as "there are no discounts": the map held nothing, the UI rendered the empty state, and
 * any write in that session persisted a list containing only that session's writes over
 * the last good cache. These tests pin the corrected behaviour.
 */

const firestoreMock = {
  getDocs: vi.fn(async (_q?: unknown): Promise<unknown> => undefined),
  onSnapshot: vi.fn(
    (
      _q?: unknown,
      _onNext?: unknown,
      _onError?: ((error: unknown) => void) | undefined
    ): (() => void) => () => undefined
  ),
  setDoc: vi.fn(async (_ref?: unknown, _data?: unknown): Promise<void> => undefined),
  updateDoc: vi.fn(async (_ref?: unknown, _data?: unknown): Promise<void> => undefined),
  deleteDoc: vi.fn(async (_ref?: unknown): Promise<void> => undefined),
};

vi.mock('../firebase/config', () => ({ db: {}, auth: { currentUser: null } }));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ name }),
  doc: (_db: unknown, col: string, id: string) => ({ col, id }),
  query: (ref: unknown) => ref,
  limit: (n: number) => n,
  getDocs: firestoreMock.getDocs,
  onSnapshot: firestoreMock.onSnapshot,
  setDoc: firestoreMock.setDoc,
  updateDoc: firestoreMock.updateDoc,
  deleteDoc: firestoreMock.deleteDoc,
}));

const CACHE_KEY = 'orderak_discounts_cache_v1';

type MemoryStorage = {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
  removeItem: (k: string) => void;
};

let storageData: Map<string, string>;
let localStorageStub: MemoryStorage;

const OLD_DISCOUNT = {
  id: 'disc-old-1',
  title: 'خصم قديم',
  scope: 'store',
  storeId: 'store-doner-ali',
  storeName: 'دونر علي',
  percentage: 20,
  isActive: true,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

function snapshotOf(docs: { id: string; data: unknown }[]) {
  return {
    size: docs.length,
    docs,
    forEach: (cb: (d: { id: string; data: () => unknown }) => void) => {
      for (const d of docs) cb({ id: d.id, data: () => d.data });
    },
  };
}

async function loadService() {
  return import('../services/discountService');
}

beforeEach(() => {
  storageData = new Map<string, string>();
  localStorageStub = {
    getItem: (k) => (storageData.has(k) ? (storageData.get(k) as string) : null),
    setItem: (k, v) => {
      storageData.set(k, v);
    },
    removeItem: (k) => {
      storageData.delete(k);
    },
  };
  // The service reads and writes window.localStorage, so give it a minimal browser.
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: localStorageStub,
    dispatchEvent: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  firestoreMock.getDocs.mockReset();
  firestoreMock.onSnapshot.mockReset();
  firestoreMock.setDoc.mockReset();
  firestoreMock.setDoc.mockResolvedValue(undefined);
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('discounts cache resilience', () => {
  it('a failed read does not look like an empty list', async () => {
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));
    const service = await loadService();
    service.clearMemoryDiscountsForTests();
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));

    firestoreMock.getDocs.mockRejectedValue(
      Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
    );

    const list = await service.getDiscounts();
    const state = service.getDiscountsLoadState();

    // The last known discounts are still there, and the failure is reported.
    expect(list.map((d) => d.id)).toContain(OLD_DISCOUNT.id);
    expect(state.hasLoadedFromRemote).toBe(false);
    expect(state.error).toContain('حصة القراءة');
  });

  it('a write in a session that never read the collection is not cached as the whole list', async () => {
    // Fresh browser, nothing cached, the collection cannot be read. The admin creates one
    // discount. Before the fix that single discount was persisted as the entire list, so
    // every later load showed one restaurant and "the rest were removed".
    const service = await loadService();
    service.clearMemoryDiscountsForTests();

    firestoreMock.getDocs.mockRejectedValue(
      Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
    );
    await service.getDiscounts();

    await service.createDiscount({
      scope: 'store',
      storeId: 'store-prostsh',
      storeName: 'بروستش',
      percentage: 15,
      isActive: true,
    });

    // Nothing may be written to the cache that claims to be the discounts list.
    expect(storageData.has(CACHE_KEY)).toBe(false);
    // The load state still says "this list is not the real one".
    expect(service.getDiscountsLoadState().hasLoadedFromRemote).toBe(false);
  });

  it('a write after a successful read is cached normally', async () => {
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));
    const service = await loadService();
    service.clearMemoryDiscountsForTests();

    firestoreMock.getDocs.mockResolvedValue(snapshotOf([{ id: OLD_DISCOUNT.id, data: OLD_DISCOUNT }]));
    await service.getDiscounts();
    expect(service.getDiscountsLoadState().hasLoadedFromRemote).toBe(true);
    expect(service.getDiscountsLoadState().error).toBeNull();

    const created = await service.createDiscount({
      scope: 'store',
      storeId: 'store-prostsh',
      storeName: 'بروستش',
      percentage: 15,
      isActive: true,
    });

    const cached = JSON.parse(storageData.get(CACHE_KEY) as string) as { id: string }[];
    const cachedIds = cached.map((d) => d.id);
    expect(cachedIds).toContain(OLD_DISCOUNT.id);
    expect(cachedIds).toContain(created.id);
  });

  it('a failing snapshot subscription reports the failure and keeps the cached list', async () => {
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));
    const service = await loadService();
    service.clearMemoryDiscountsForTests();
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));

    firestoreMock.onSnapshot.mockImplementation(
      (
        _q: unknown,
        _onNext: unknown,
        onError?: (error: unknown) => void
      ) => {
        onError?.(
          Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
        );
        return () => undefined;
      }
    );

    const emitted: { id: string }[][] = [];
    const states: { hasLoadedFromRemote: boolean; error: string | null }[] = [];
    const unsub = service.subscribeDiscounts(
      (list) => emitted.push(list.map((d) => ({ id: d.id }))),
      (state) => states.push(state)
    );
    unsub();

    const lastEmitted = emitted[emitted.length - 1] ?? [];
    expect(lastEmitted.map((d) => d.id)).toContain(OLD_DISCOUNT.id);
    expect(states.some((s) => s.error !== null && s.hasLoadedFromRemote === false)).toBe(true);
    // A quota-exhausted database is not retried: retries would only add refused reads.
    expect(firestoreMock.onSnapshot).toHaveBeenCalledTimes(1);
  });
});

describe('seeded fallback campaign', () => {
  const EXPECTED_STORE_IDS = [
    'store-1890',
    'store-chef-osama',
    'store-bonbon',
    'store-doner-ali',
    'store-snax-lab',
  ];

  it('serves the seeded campaign when the collection cannot be read and nothing is cached', async () => {
    const service = await loadService();
    service.clearMemoryDiscountsForTests();

    firestoreMock.getDocs.mockRejectedValue(
      Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
    );

    const list = await service.getDiscounts();

    expect(list).toHaveLength(5);
    expect(list.map((d) => d.storeId).sort()).toEqual([...EXPECTED_STORE_IDS].sort());
    for (const discount of list) {
      expect(discount.percentage).toBe(10);
      expect(discount.title).toBe('عروض اوردرك');
      expect(discount.scope).toBe('store');
      expect(discount.isActive).toBe(true);
      expect(discount.endsAt).toBeUndefined();
      expect(service.isSeededFallbackDiscount(discount.id)).toBe(true);
    }
    expect(service.getDiscountsLoadState().usingSeededFallback).toBe(true);
  });

  it('never persists the seeded campaign as the stored collection', async () => {
    const service = await loadService();
    service.clearMemoryDiscountsForTests();

    firestoreMock.getDocs.mockRejectedValue(
      Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
    );
    await service.getDiscounts();

    expect(storageData.has(CACHE_KEY)).toBe(false);
  });

  it('refuses to edit, toggle or delete a seeded fallback id', async () => {
    const service = await loadService();
    service.clearMemoryDiscountsForTests();
    const seedId = 'disc-seed-orodak-1890';

    await expect(
      service.updateDiscount(seedId, {
        scope: 'store',
        storeId: 'store-1890',
        storeName: '1890',
        percentage: 20,
        isActive: true,
      })
    ).rejects.toThrow();

    await expect(service.toggleDiscountStatus(seedId, false)).rejects.toThrow();
    await expect(service.deleteDiscount(seedId)).rejects.toThrow();

    expect(firestoreMock.setDoc).not.toHaveBeenCalled();
    expect(firestoreMock.updateDoc).not.toHaveBeenCalled();
    expect(firestoreMock.deleteDoc).not.toHaveBeenCalled();
  });

  it('does not serve seeds while a real list is known', async () => {
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));
    const service = await loadService();
    service.clearMemoryDiscountsForTests();
    storageData.set(CACHE_KEY, JSON.stringify([OLD_DISCOUNT]));

    firestoreMock.getDocs.mockRejectedValue(
      Object.assign(new Error('Quota limit exceeded'), { code: 'resource-exhausted' })
    );

    const list = await service.getDiscounts();
    expect(list.map((d) => d.id)).toEqual([OLD_DISCOUNT.id]);
    expect(service.getDiscountsLoadState().usingSeededFallback).toBe(false);
  });
});
