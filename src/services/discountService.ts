import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Discount, DiscountScope } from '../types';
import {
  COLLECTIONS,
  normalizeDiscountPercentage,
  sanitizeUserText,
} from '../../shared';

export const DISCOUNTS_UPDATED_EVENT = 'orderak:discounts-updated';
const DISCOUNTS_CACHE_KEY = 'orderak_discounts_cache_v1';

export interface SaveDiscountInput {
  title?: string;
  scope: DiscountScope;
  storeId: string;
  storeName: string;
  productId?: string;
  productName?: string;
  percentage: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  createdBy?: string;
}

const memoryDiscounts = new Map<string, Discount>();
let hasLoadedCache = false;

function loadCacheOnce(): void {
  if (hasLoadedCache) return;
  hasLoadedCache = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(DISCOUNTS_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object' && typeof (item as Discount).id === 'string') {
          memoryDiscounts.set((item as Discount).id, item as Discount);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = sortDiscounts(Array.from(memoryDiscounts.values())).slice(0, 100);
    window.localStorage.setItem(DISCOUNTS_CACHE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function emitDiscountsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(DISCOUNTS_UPDATED_EVENT, {
      detail: sortDiscounts(Array.from(memoryDiscounts.values())),
    })
  );
}

function sortDiscounts(list: Discount[]): Discount[] {
  return [...list].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function clearMemoryDiscountsForTests(): void {
  memoryDiscounts.clear();
  hasLoadedCache = false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(DISCOUNTS_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function getInstantDiscounts(): Discount[] {
  loadCacheOnce();
  return sortDiscounts(Array.from(memoryDiscounts.values()));
}

function normalizeIsoDateOptional(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new Error('صيغة التاريخ والوقت غير صالحة.');
  }
  return new Date(ms).toISOString();
}

export function validateDiscountInput(input: SaveDiscountInput): {
  title: string;
  scope: DiscountScope;
  storeId: string;
  storeName: string;
  productId?: string;
  productName?: string;
  percentage: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  createdBy?: string;
} {
  const scope: DiscountScope = input.scope === 'product' ? 'product' : 'store';
  const storeId = sanitizeUserText(input.storeId, 128);
  const storeName = sanitizeUserText(input.storeName, 150);

  if (!storeId || !storeName) {
    throw new Error('يرجى اختيار المطعم أو المتجر أولاً.');
  }

  let productId: string | undefined;
  let productName: string | undefined;
  if (scope === 'product') {
    productId = sanitizeUserText(input.productId || '', 128);
    productName = sanitizeUserText(input.productName || '', 150);
    if (!productId) {
      throw new Error('يرجى اختيار المنتج المطلوب تطبيق الخصم عليه.');
    }
  }

  const rawPercentage = Number(input.percentage);
  if (!Number.isFinite(rawPercentage) || rawPercentage < 1 || rawPercentage > 100) {
    throw new Error('نسبة الخصم يجب أن تكون بين 1% و 100%.');
  }
  const percentage = normalizeDiscountPercentage(rawPercentage);

  const startsAt = normalizeIsoDateOptional(input.startsAt);
  const endsAt = normalizeIsoDateOptional(input.endsAt);

  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    throw new Error('تاريخ نهاية الخصم يجب أن يكون بعد تاريخ البداية.');
  }

  const defaultTitle =
    scope === 'store'
      ? `خصم ${percentage}% على ${storeName}`
      : `خصم ${percentage}% على ${productName || 'المنتج'}`;
  const title = sanitizeUserText(input.title || '', 150) || defaultTitle;

  return {
    title,
    scope,
    storeId,
    storeName,
    ...(productId ? { productId } : {}),
    ...(productName ? { productName } : {}),
    percentage,
    isActive: Boolean(input.isActive),
    ...(startsAt ? { startsAt } : {}),
    ...(endsAt ? { endsAt } : {}),
    ...(input.createdBy ? { createdBy: sanitizeUserText(input.createdBy, 128) } : {}),
  };
}

export async function getDiscounts(): Promise<Discount[]> {
  loadCacheOnce();
  try {
    const q = query(collection(db, COLLECTIONS.DISCOUNTS), limit(100));
    const snap = await Promise.race([
      getDocs(q),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore discounts fetch timeout')), 5000)
      ),
    ]);
    memoryDiscounts.clear();
    snap.forEach((d) => {
      const data = d.data() as Partial<Discount>;
      memoryDiscounts.set(d.id, { ...(data as Discount), id: d.id });
    });
    persistCache();
    return sortDiscounts(Array.from(memoryDiscounts.values()));
  } catch {
    return getInstantDiscounts();
  }
}

export function subscribeDiscounts(onUpdate: (discounts: Discount[]) => void): Unsubscribe {
  loadCacheOnce();
  const initial = getInstantDiscounts();
  if (initial.length > 0) {
    onUpdate(initial);
  }

  const q = query(collection(db, COLLECTIONS.DISCOUNTS), limit(100));
  const unsubSnapshot = onSnapshot(
    q,
    (snapshot) => {
      memoryDiscounts.clear();
      snapshot.forEach((d) => {
        const data = d.data() as Partial<Discount>;
        memoryDiscounts.set(d.id, { ...(data as Discount), id: d.id });
      });
      persistCache();
      onUpdate(sortDiscounts(Array.from(memoryDiscounts.values())));
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.DISCOUNTS);
      onUpdate(getInstantDiscounts());
    }
  );

  if (typeof window === 'undefined') {
    return unsubSnapshot;
  }

  const handleLocalEvent = () => {
    onUpdate(getInstantDiscounts());
  };
  window.addEventListener(DISCOUNTS_UPDATED_EVENT, handleLocalEvent);

  return () => {
    unsubSnapshot();
    window.removeEventListener(DISCOUNTS_UPDATED_EVENT, handleLocalEvent);
  };
}

export async function createDiscount(input: SaveDiscountInput): Promise<Discount> {
  loadCacheOnce();
  const validated = validateDiscountInput(input);
  const nowIso = new Date().toISOString();
  const id = `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const discount: Discount = stripUndefinedDeep({
    id,
    ...validated,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  memoryDiscounts.set(id, discount);
  persistCache();
  emitDiscountsUpdated();

  await setDoc(doc(db, COLLECTIONS.DISCOUNTS, id), discount);
  return discount;
}

export async function updateDiscount(
  discountId: string,
  input: SaveDiscountInput
): Promise<Discount> {
  loadCacheOnce();
  const existing = memoryDiscounts.get(discountId);
  const validated = validateDiscountInput(input);
  const nowIso = new Date().toISOString();

  const updated: Discount = stripUndefinedDeep({
    id: discountId,
    ...validated,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  memoryDiscounts.set(discountId, updated);
  persistCache();
  emitDiscountsUpdated();

  await setDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId), updated);
  return updated;
}

export async function toggleDiscountStatus(
  discountId: string,
  isActive: boolean
): Promise<void> {
  loadCacheOnce();
  const nowIso = new Date().toISOString();
  const existing = memoryDiscounts.get(discountId);
  if (existing) {
    memoryDiscounts.set(discountId, {
      ...existing,
      isActive,
      updatedAt: nowIso,
    });
    persistCache();
    emitDiscountsUpdated();
  }

  await updateDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId), {
    isActive,
    updatedAt: nowIso,
  });
}

export async function deleteDiscount(discountId: string): Promise<void> {
  loadCacheOnce();
  memoryDiscounts.delete(discountId);
  persistCache();
  emitDiscountsUpdated();

  await deleteDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId));
}
