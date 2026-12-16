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
import { INITIAL_DISCOUNTS } from '../data/initialData';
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
// True only after a read of the discounts collection actually succeeded. Until then the
// in-memory map holds nothing but this session's own writes, so it must never be treated
// as the real list, and must never be persisted over the last good cache.
let hasRemoteSnapshot = false;
let lastLoadError: string | null = null;

export interface DiscountsLoadState {
  hasLoadedFromRemote: boolean;
  error: string | null;
  /** True when the list on screen is the seeded campaign, not real records. */
  usingSeededFallback: boolean;
}

const SEEDED_FALLBACK_IDS = new Set(INITIAL_DISCOUNTS.map((d) => d.id));

/** Whether an id belongs to the seeded fallback campaign rather than a stored discount. */
export function isSeededFallbackDiscount(discountId: string): boolean {
  return SEEDED_FALLBACK_IDS.has(discountId);
}

/**
 * Whether the discounts list is backed by a real read of the collection, or only by what
 * this browser happens to have cached / written. A failed read is NOT "there are no
 * discounts", and the UI needs to be able to tell the two apart.
 */
export function getDiscountsLoadState(): DiscountsLoadState {
  return {
    hasLoadedFromRemote: hasRemoteSnapshot,
    error: lastLoadError,
    usingSeededFallback: lastLoadError !== null && memoryDiscounts.size === 0,
  };
}

/**
 * What to show when the collection cannot be read: the last list this browser actually saw,
 * or, if it has never seen one, the seeded campaign. Served only after a failed read, and
 * never persisted anywhere, so it can never be mistaken for the stored collection.
 */
export function getFallbackDiscounts(): Discount[] {
  const cached = getInstantDiscounts();
  if (cached.length > 0) return cached;
  return INITIAL_DISCOUNTS.map((discount) => ({ ...discount }));
}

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
  // Never overwrite the last good cache with a list we only know locally. If no remote
  // snapshot has landed yet, the map holds just this session's writes, and persisting it
  // would erase every discount this browser had cached.
  if (!hasRemoteSnapshot) return;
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
  hasRemoteSnapshot = false;
  lastLoadError = null;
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
    const next = new Map<string, Discount>();
    snap.forEach((d) => {
      const data = d.data() as Partial<Discount>;
      next.set(d.id, { ...(data as Discount), id: d.id });
    });
    memoryDiscounts.clear();
    next.forEach((discount, id) => memoryDiscounts.set(id, discount));
    hasRemoteSnapshot = true;
    lastLoadError = null;
    persistCache();
    return sortDiscounts(Array.from(memoryDiscounts.values()));
  } catch (err) {
    lastLoadError = mapDiscountLoadError(err);
    return getFallbackDiscounts();
  }
}

function mapDiscountLoadError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${msg}`.toLowerCase();

  if (
    code === 'resource-exhausted' ||
    combined.includes('quota') ||
    combined.includes('resource_exhausted')
  ) {
    return 'قاعدة البيانات تجاوزت حصة القراءة اليومية، فتعذّر تحميل الخصومات. البيانات المحفوظة لم تُحذف — أعد تحميل الصفحة بعد تجديد الحصة أو بعد تفعيل الفاتورة.';
  }
  if (code === 'permission-denied' || combined.includes('missing or insufficient permissions')) {
    return 'صلاحيات الحساب لا تسمح بقراءة الخصومات حالياً.';
  }
  if (code === 'unavailable' || combined.includes('network') || combined.includes('offline')) {
    return 'تعذر الاتصال بقاعدة البيانات لتحميل الخصومات. تحقق من الإنترنت وأعد المحاولة.';
  }
  return 'تعذر تحميل قائمة الخصومات من قاعدة البيانات. القائمة المعروضة قد تكون ناقصة.';
}

function mapDiscountWriteError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${msg}`.toLowerCase();

  if (code === 'permission-denied' || combined.includes('missing or insufficient permissions')) {
    return new Error(
      'صلاحيات الحساب لا تسمح بحفظ الخصم حالياً. تأكد من تفعيل البريد الإلكتروني لحساب المشرف أو تسجيل الدخول عبر Google.'
    );
  }
  if (code === 'unauthenticated') {
    return new Error('انتهت جلسة تسجيل الدخول. يرجى تسجيل الدخول بحساب المشرف والمحاولة مرة أخرى.');
  }
  if (code === 'unavailable' || combined.includes('network') || combined.includes('offline')) {
    return new Error('تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت وحاول مرة أخرى.');
  }
  return err instanceof Error ? err : new Error('تعذر حفظ بيانات الخصم.');
}

export function subscribeDiscounts(
  onUpdate: (discounts: Discount[]) => void,
  onLoadState?: (state: DiscountsLoadState) => void
): Unsubscribe {
  loadCacheOnce();
  const initial = getInstantDiscounts();
  if (initial.length > 0) {
    onUpdate(initial);
  }

  let isDisposed = false;
  let activeUnsub: Unsubscribe = () => {};
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const attachSnapshot = () => {
    if (isDisposed) return;
    const q = query(collection(db, COLLECTIONS.DISCOUNTS), limit(100));
    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        retryAttempt = 0;
        const next = new Map<string, Discount>();
        snapshot.forEach((d) => {
          const data = d.data() as Partial<Discount>;
          next.set(d.id, { ...(data as Discount), id: d.id });
        });
        memoryDiscounts.clear();
        next.forEach((discount, id) => memoryDiscounts.set(id, discount));
        hasRemoteSnapshot = true;
        lastLoadError = null;
        persistCache();
        onUpdate(sortDiscounts(Array.from(memoryDiscounts.values())));
        onLoadState?.(getDiscountsLoadState());
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.DISCOUNTS);
        lastLoadError = mapDiscountLoadError(error);
        // Keep the last list we actually knew about, or the seeded campaign if this
        // browser has never read one. A failed read is not an empty list, and reporting
        // one as empty is what makes saved discounts look deleted.
        onUpdate(getFallbackDiscounts());
        onLoadState?.(getDiscountsLoadState());

        // Do not retry a quota-exhausted database: every retry is another refused read,
        // and every open tab would add more of them. Wait for the quota to reset instead.
        const errorCode =
          typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code?: unknown }).code || '')
            : '';
        if (errorCode === 'resource-exhausted') return;

        if (!isDisposed && retryAttempt < 5 && typeof window !== 'undefined') {
          retryAttempt += 1;
          if (retryTimer) clearTimeout(retryTimer);
          // Back off instead of hammering the database every 5 seconds.
          const delay = Math.min(5000 * 2 ** (retryAttempt - 1), 60000);
          retryTimer = setTimeout(() => {
            activeUnsub();
            attachSnapshot();
          }, delay);
        }
      }
    );
  };

  attachSnapshot();

  if (typeof window === 'undefined') {
    return () => {
      isDisposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      activeUnsub();
    };
  }

  const handleLocalEvent = () => {
    onUpdate(getInstantDiscounts());
  };
  window.addEventListener(DISCOUNTS_UPDATED_EVENT, handleLocalEvent);

  return () => {
    isDisposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    activeUnsub();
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

  try {
    await setDoc(doc(db, COLLECTIONS.DISCOUNTS, id), discount);
  } catch (err) {
    throw mapDiscountWriteError(err);
  }

  memoryDiscounts.set(id, discount);
  persistCache();
  emitDiscountsUpdated();
  return discount;
}

function assertNotSeededFallback(discountId: string): void {
  if (isSeededFallbackDiscount(discountId)) {
    throw new Error(
      'هذا الخصم من البيانات الاحتياطية داخل الكود وليس خصماً محفوظاً، فلا يمكن تعديله أو حذفه من هنا. أعد المحاولة بعد عودة القراءة من قاعدة البيانات.'
    );
  }
}

export async function updateDiscount(
  discountId: string,
  input: SaveDiscountInput
): Promise<Discount> {
  loadCacheOnce();
  assertNotSeededFallback(discountId);
  const existing = memoryDiscounts.get(discountId);
  const validated = validateDiscountInput(input);
  const nowIso = new Date().toISOString();

  const updated: Discount = stripUndefinedDeep({
    id: discountId,
    ...validated,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  try {
    await setDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId), updated);
  } catch (err) {
    throw mapDiscountWriteError(err);
  }

  memoryDiscounts.set(discountId, updated);
  persistCache();
  emitDiscountsUpdated();
  return updated;
}

export async function toggleDiscountStatus(
  discountId: string,
  isActive: boolean
): Promise<void> {
  loadCacheOnce();
  assertNotSeededFallback(discountId);
  const nowIso = new Date().toISOString();
  const existing = memoryDiscounts.get(discountId);

  try {
    await updateDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId), {
      isActive,
      updatedAt: nowIso,
    });
  } catch (err) {
    throw mapDiscountWriteError(err);
  }

  if (existing) {
    memoryDiscounts.set(discountId, {
      ...existing,
      isActive,
      updatedAt: nowIso,
    });
    persistCache();
    emitDiscountsUpdated();
  }
}

export async function deleteDiscount(discountId: string): Promise<void> {
  loadCacheOnce();
  assertNotSeededFallback(discountId);
  try {
    await deleteDoc(doc(db, COLLECTIONS.DISCOUNTS, discountId));
  } catch (err) {
    throw mapDiscountWriteError(err);
  }

  memoryDiscounts.delete(discountId);
  persistCache();
  emitDiscountsUpdated();
}
