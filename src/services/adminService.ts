import {
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  increment,
  query,
  limit,
} from 'firebase/firestore';
import { logEvent } from 'firebase/analytics';
import { db, analytics, isCurrentUserAdmin } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import {
  Store,
  Product,
  Offer,
  Order,
  PlatformSettings,
  HeroSlideConfig,
  PaymentStatus,
  OrderStatus,
} from '../types';
import { INITIAL_STORES, INITIAL_PRODUCTS } from '../data/initialData';
import {
  normalizeOrder,
  ORDER_UPDATED_EVENT,
  saveMemoryFallbackOrder,
} from './orderService';
import { getInstantStores, saveLocalStores } from './storeService';
import { getInstantOffers } from './offerService';
import { normalizeBannerImageUrl } from './bannerService';
import { COMPLAINTS_CONTACT } from '../../shared';

import { DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE } from '../utils/whatsappMessage';

const SETTINGS_CACHE_KEY = 'orderak_platform_settings_v1';
export const HERO_BANNERS_UPDATED_EVENT = 'orderak:hero-banners-updated';
export const PLATFORM_SETTINGS_UPDATED_EVENT = 'orderak:platform-settings-updated';

export const DEFAULT_HERO_SLIDES: HeroSlideConfig[] = [
  {
    id: 'hero-slide-1',
    titlePrefix: '',
    highlight: '',
    subtitle: '',
    ctaLabel: '',
    image: '/hero/default-banner.jpg',
    showOverlayText: false,
    order: 1,
    isActive: true,
  },
];

function sanitizeHeroSlides(slides: HeroSlideConfig[]): HeroSlideConfig[] {
  const cleaned = slides.filter(
    (s) =>
      s.id !== 'hero-slide-promo-10egp' &&
      !String(s.titlePrefix || '').includes('توصيل مجاني') &&
      !String(s.highlight || '').includes('توصيل مجاني') &&
      !String(s.subtitle || '').includes('توصيل مجاني')
  );
  const allLegacyDefaultPlaceholders =
    cleaned.length > 0 &&
    cleaned.every(
      (s) =>
        (!s.image || s.image.trim() === '/hero/burger-combo.png') &&
        !s.storagePath &&
        !s.mobileImage &&
        !s.linkUrl &&
        s.showOverlayText !== true
    );
  const base =
    cleaned.length > 0 && !allLegacyDefaultPlaceholders ? cleaned : DEFAULT_HERO_SLIDES;
  return [...base]
    .map((s, idx) => {
      const normalizedImg =
        !s.image || s.image.trim() === '/hero/burger-combo.png'
          ? '/hero/default-banner.jpg'
          : s.image;
      return {
        ...s,
        image: normalizedImg,
        showOverlayText: s.showOverlayText === true,
        order: typeof s.order === 'number' && Number.isFinite(s.order) ? s.order : idx + 1,
        isActive: s.isActive !== false,
      };
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function getInstantHeroSlides(): HeroSlideConfig[] {
  try {
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as PlatformSettings;
        if (Array.isArray(parsed.heroSlides) && parsed.heroSlides.length > 0) {
          return sanitizeHeroSlides(parsed.heroSlides);
        }
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_HERO_SLIDES;
}

export async function saveHeroSlides(heroSlides: HeroSlideConfig[]): Promise<void> {
  const current = await getPlatformSettings();
  await savePlatformSettings(
    {
      ...current,
      heroSlides,
    },
    { throwOnRemoteError: true }
  );
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<HeroSlideConfig[]>(HERO_BANNERS_UPDATED_EVENT, {
        detail: heroSlides,
      })
    );
  }
}

export function normalizeHeroSlides(
  slides: HeroSlideConfig[],
  fallbackSubtitle = '',
  fallbackCtaLabel = ''
): HeroSlideConfig[] {
  const nowIso = new Date().toISOString();
  return slides.map((s, idx) => {
    const rawImage = normalizeBannerImageUrl((s.image || '').trim());
    const safeImage =
      rawImage &&
      !rawImage.toLowerCase().startsWith('data:') &&
      rawImage !== '/hero/burger-combo.png'
        ? rawImage
        : '/hero/default-banner.jpg';
    const rawMobileImage = normalizeBannerImageUrl((s.mobileImage || '').trim());
    const safeMobileImage =
      rawMobileImage && !rawMobileImage.toLowerCase().startsWith('data:')
        ? rawMobileImage
        : undefined;

    const showOverlayText = s.showOverlayText === true;

    const cleanPrefix = (s.titlePrefix || '').trim();
    const cleanHighlight = (s.highlight || '').trim();
    const cleanSubtitle = (s.subtitle || '').trim();
    const cleanCta = (s.ctaLabel || '').trim();

    return {
      id: s.id || `hero-slide-${idx + 1}`,
      titlePrefix: cleanPrefix || (showOverlayText ? 'اطلب أكلك' : ''),
      highlight: cleanHighlight || (showOverlayText ? 'المفضل !' : ''),
      subtitle: cleanSubtitle || (showOverlayText ? fallbackSubtitle : ''),
      ctaLabel: cleanCta || (showOverlayText ? fallbackCtaLabel : ''),
      image: safeImage,
      ...(safeMobileImage ? { mobileImage: safeMobileImage } : {}),
      ...(s.linkUrl?.trim() ? { linkUrl: s.linkUrl.trim() } : {}),
      order: typeof s.order === 'number' && Number.isFinite(s.order) ? s.order : idx + 1,
      ...(s.storagePath?.trim() ? { storagePath: s.storagePath.trim() } : {}),
      ...(s.mobileStoragePath?.trim()
        ? { mobileStoragePath: s.mobileStoragePath.trim() }
        : {}),
      ...(s.offerCode?.trim() ? { offerCode: s.offerCode.trim() } : {}),
      showOverlayText,
      isActive: s.isActive !== false,
      createdAt: s.createdAt || nowIso,
      updatedAt: nowIso,
    };
  });
}

export function createDefaultHeroSlide(orderIndex = 1): HeroSlideConfig {
  const nowIso = new Date().toISOString();
  return {
    id: `hero-slide-${Date.now()}`,
    titlePrefix: '',
    highlight: '',
    subtitle: '',
    ctaLabel: '',
    image: '/hero/default-banner.jpg',
    showOverlayText: false,
    order: orderIndex,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface DatabaseStats {
  storesCount: number;
  productsCount: number;
  ordersCount: number;
  offersCount: number;
  stores: { id: string; name: string }[];
  products: { id: string; name: string; storeId: string }[];
  offers: { id: string; code: string; title: string }[];
  orders: { id: string; orderNumber: string }[];
}

export async function fetchDatabaseStats(): Promise<DatabaseStats> {
  const stats: DatabaseStats = {
    storesCount: 0,
    productsCount: 0,
    ordersCount: 0,
    offersCount: 0,
    stores: [],
    products: [],
    offers: [],
    orders: [],
  };

  try {
    const [storesSnap, productsSnap, offersSnap, ordersSnap] = await Promise.all([
      getDocs(query(collection(db, 'stores'), limit(50))),
      getDocs(query(collection(db, 'products'), limit(50))),
      getDocs(query(collection(db, 'offers'), limit(50))),
      getDocs(query(collection(db, 'orders'), limit(50))),
    ]);

    stats.storesCount = storesSnap.size;
    storesSnap.forEach((d) => {
      const data = d.data() as Partial<Store>;
      stats.stores.push({ id: d.id, name: data.name || d.id });
    });

    stats.productsCount = productsSnap.size;
    productsSnap.forEach((d) => {
      const data = d.data() as Partial<Product>;
      stats.products.push({ id: d.id, name: data.name || d.id, storeId: data.storeId || '' });
    });

    stats.offersCount = offersSnap.size;
    offersSnap.forEach((d) => {
      const data = d.data() as Partial<Offer>;
      stats.offers.push({ id: d.id, code: data.code || '', title: data.title || '' });
    });

    stats.ordersCount = ordersSnap.size;
    ordersSnap.forEach((d) => {
      const data = d.data() as Partial<Order>;
      stats.orders.push({ id: d.id, orderNumber: data.orderNumber || d.id });
    });
  } catch {
    const localStores = getInstantStores();
    stats.storesCount = localStores.length;
    stats.stores = localStores.map((s) => ({ id: s.id, name: s.name }));
    stats.productsCount = INITIAL_PRODUCTS.length;
    stats.products = INITIAL_PRODUCTS.map((p) => ({
      id: p.id,
      name: p.name,
      storeId: p.storeId,
    }));
    const localOffers = getInstantOffers();
    stats.offersCount = localOffers.length;
    stats.offers = localOffers.map((o) => ({ id: o.id, code: o.code, title: o.title }));
  }

  return stats;
}

function buildDefaultPlatformSettings(): PlatformSettings {
  return {
    vodafoneCashNumber: '01034034220',
    instaPayAccount: 'orderak.faqous@instapay',
    orangeCashNumber: '',
    etisalatCashNumber: '',
    wePayNumber: '',
    walletRecipientName: 'إدارة أوردرك فاقوس',
    walletInstructions:
      'يرجى تحويل المبلغ بدقة مع كتابة رقم المرجع أو رفع صورة التحويل لسرعة اعتماد الطلب.',
    complaintsContactName: COMPLAINTS_CONTACT.fullName,
    complaintsPhone: COMPLAINTS_CONTACT.phone,
    whatsappConfirmationTemplate: DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE,
    heroSlides: DEFAULT_HERO_SLIDES,
  };
}

function mergePlatformSettingsData(data?: Partial<PlatformSettings> | null): PlatformSettings {
  const defaultSettings = buildDefaultPlatformSettings();
  if (!data) return defaultSettings;
  return {
    ...defaultSettings,
    ...data,
    complaintsContactName:
      data.complaintsContactName || defaultSettings.complaintsContactName,
    complaintsPhone: data.complaintsPhone || defaultSettings.complaintsPhone,
    whatsappConfirmationTemplate:
      data.whatsappConfirmationTemplate || defaultSettings.whatsappConfirmationTemplate,
    heroSlides:
      Array.isArray(data.heroSlides) && data.heroSlides.length > 0
        ? sanitizeHeroSlides(data.heroSlides)
        : defaultSettings.heroSlides,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const defaultSettings = buildDefaultPlatformSettings();

  try {
    const docRef = doc(db, 'settings', 'platform_settings');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const merged = mergePlatformSettingsData(snap.data() as PlatformSettings);
      try {
        localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && merged.heroSlides) {
        window.dispatchEvent(
          new CustomEvent<HeroSlideConfig[]>(HERO_BANNERS_UPDATED_EVENT, {
            detail: merged.heroSlides,
          })
        );
      }
      return merged;
    }
  } catch {
    // ignore
  }

  try {
    const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (cached) {
      return mergePlatformSettingsData(JSON.parse(cached) as PlatformSettings);
    }
  } catch {
    // ignore
  }

  return defaultSettings;
}

export function subscribePlatformSettings(
  onUpdate: (settings: PlatformSettings) => void
): () => void {
  let unsubSnapshot = () => {};
  try {
    const docRef = doc(db, 'settings', 'platform_settings');
    unsubSnapshot = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const merged = mergePlatformSettingsData(snap.data() as PlatformSettings);
          try {
            localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          onUpdate(merged);
        } else {
          onUpdate(buildDefaultPlatformSettings());
        }
      },
      () => {
        getPlatformSettings().then(onUpdate).catch(() => {});
      }
    );
  } catch {
    getPlatformSettings().then(onUpdate).catch(() => {});
  }

  const handleSettingsEvent = (e: Event) => {
    const custom = e as CustomEvent<PlatformSettings>;
    if (custom.detail) {
      onUpdate(mergePlatformSettingsData(custom.detail));
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(PLATFORM_SETTINGS_UPDATED_EVENT, handleSettingsEvent);
  }

  return () => {
    unsubSnapshot();
    if (typeof window !== 'undefined') {
      window.removeEventListener(PLATFORM_SETTINGS_UPDATED_EVENT, handleSettingsEvent);
    }
  };
}

export async function savePlatformSettings(
  settings: PlatformSettings,
  options?: { throwOnRemoteError?: boolean }
): Promise<void> {
  let existingSlides: HeroSlideConfig[] | undefined;
  try {
    const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as PlatformSettings;
      existingSlides = parsed.heroSlides;
    }
  } catch {
    // ignore
  }

  const payload = stripUndefinedDeep({
    ...settings,
    heroSlides: settings.heroSlides ?? existingSlides ?? DEFAULT_HERO_SLIDES,
    updatedAt: new Date().toISOString(),
  });

  try {
    const docRef = doc(db, 'settings', 'platform_settings');
    await setDoc(docRef, payload, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, 'settings/platform_settings');
    if (options?.throwOnRemoteError) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      if (code === 'permission-denied') {
        throw new Error(
          'صلاحيات الحساب لا تسمح بحفظ البانر في السحابة. تأكد من تفعيل البريد الإلكتروني أو تسجيل الدخول عبر Google.'
        );
      }
      throw error;
    }
  }

  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  if (typeof window !== 'undefined' && payload.heroSlides) {
    window.dispatchEvent(
      new CustomEvent<HeroSlideConfig[]>(HERO_BANNERS_UPDATED_EVENT, {
        detail: payload.heroSlides,
      })
    );
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PlatformSettings>(PLATFORM_SETTINGS_UPDATED_EVENT, {
        detail: payload as PlatformSettings,
      })
    );
  }
}

export async function updateOrderPaymentStatus(
  orderId: string,
  paymentStatus: PaymentStatus,
  reviewNotes?: string,
  fallbackBaseOrder?: Order
): Promise<Order | null> {
  const now = new Date().toISOString();
  try {
    const docRef = doc(db, 'orders', orderId);
    const updateData: Record<string, unknown> = {
      paymentStatus,
      updatedAt: now,
      ...(reviewNotes !== undefined
        ? {
            'walletDetails.reviewNotes': reviewNotes,
            'walletDetails.reviewedAt': now,
          }
        : {}),
    };
    await setDoc(docRef, updateData, { merge: true });
    return fallbackBaseOrder
      ? normalizeOrder({ ...fallbackBaseOrder, paymentStatus, updatedAt: now })
      : null;
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `orders/${orderId}`);
    return null;
  }
}

export async function modifyOrderDetails(
  orderId: string,
  params: {
    items: Order['items'];
    deliveryFee: number;
    discount: number;
    adminModificationNotes?: string;
    status?: OrderStatus;
  },
  fallbackBaseOrder?: Order
): Promise<Order | null> {
  const now = new Date().toISOString();
  const safeDeliveryFee = Math.max(0, Number(params.deliveryFee) || 0);
  const safeDiscount = Math.max(0, Number(params.discount) || 0);
  const subtotal = params.items.reduce((acc, it) => acc + it.totalPrice, 0);
  const total = Math.max(0, subtotal + safeDeliveryFee - safeDiscount);

  const updateData: Partial<Order> = stripUndefinedDeep({
    items: params.items,
    subtotal,
    deliveryFee: safeDeliveryFee,
    deliveryFeeSetByAdmin: true,
    discount: safeDiscount,
    total,
    adminModified: true,
    adminModificationNotes:
      params.adminModificationNotes || 'تم تحديث تفاصيل الطلب من قبل الإدارة',
    updatedAt: now,
    ...(params.status ? { status: params.status } : {}),
  });

  const merged = fallbackBaseOrder
    ? normalizeOrder({ ...fallbackBaseOrder, ...updateData, id: orderId })
    : null;
  if (merged) {
    saveMemoryFallbackOrder(merged);
  }

  try {
    const docRef = doc(db, 'orders', orderId);
    await setDoc(docRef, updateData, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `orders/${orderId}`);
  }

  if (typeof window !== 'undefined' && merged) {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: merged }));
  }
  return merged;
}

export async function confirmOrderAndSetDeliveryFee(
  orderId: string,
  deliveryFee: number,
  options?: {
    notes?: string;
    nextStatus?: OrderStatus;
    fallbackBaseOrder?: Order;
  }
): Promise<Order | null> {
  const now = new Date().toISOString();
  const safeFee = Math.max(0, Math.round(Number(deliveryFee) * 100) / 100);
  const baseOrder = options?.fallbackBaseOrder;
  const docRef = doc(db, 'orders', orderId);

  let currentData: Order | undefined = baseOrder;
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      currentData = normalizeOrder(
        { ...(snap.data() as Partial<Order>), id: snap.id },
        baseOrder
      );
    }
  } catch {
    // fallback to baseOrder
  }

  const subtotal =
    typeof currentData?.subtotal === 'number'
      ? currentData.subtotal
      : (currentData?.items || []).reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
  const discount = Math.max(0, Number(currentData?.discount) || 0);
  const total = Math.max(0, subtotal + safeFee - discount);

  const currentStatus = currentData?.status || 'new';
  const resolvedStatus: OrderStatus =
    options?.nextStatus ||
    (currentStatus === 'new' || currentStatus === 'under_review'
      ? 'accepted'
      : currentStatus);

  const feeNote =
    options?.notes?.trim() ||
    (resolvedStatus === 'accepted'
      ? `تم قبول الطلب وتحديد رسوم التوصيل: ${safeFee} ج.م`
      : `تم تحديث رسوم التوصيل من الإدارة: ${safeFee} ج.م`);

  const prevHistory = currentData?.statusHistory || [];
  const nextHistoryEntry = stripUndefinedDeep({
    status: resolvedStatus,
    previousStatus: currentStatus !== resolvedStatus ? currentStatus : undefined,
    timestamp: now,
    note: feeNote,
    actor: 'admin' as const,
  });

  const updateData: Partial<Order> = stripUndefinedDeep({
    deliveryFee: safeFee,
    deliveryFeeSetByAdmin: true,
    total,
    status: resolvedStatus,
    statusNotes: feeNote,
    statusHistory: [...prevHistory, nextHistoryEntry],
    updatedAt: now,
  });

  const merged = normalizeOrder({ ...(currentData || {}), ...updateData, id: orderId });
  saveMemoryFallbackOrder(merged);

  try {
    await setDoc(docRef, updateData, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `orders/${orderId}`);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: merged }));
  }

  return merged;
}

export async function exportDatabaseBackup(): Promise<string> {
  const backup: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    platform: 'أوردرك فاقوس (Orderak Faqous)',
    collections: {},
  };

  const collections = ['stores', 'products', 'offers', 'orders', 'settings'];
  for (const col of collections) {
    try {
      const snap = await getDocs(query(collection(db, col), limit(50)));
      (backup.collections as Record<string, unknown[]>)[col] = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
    } catch {
      // ignore
    }
  }

  return JSON.stringify(backup, null, 2);
}

export async function purgeAllDatabaseData(): Promise<{
  deletedStores: number;
  deletedProducts: number;
  deletedOffers: number;
  deletedOrders: number;
}> {
  let deletedStores = 0;
  let deletedProducts = 0;
  let deletedOffers = 0;
  let deletedOrders = 0;

  try {
    const productsSnap = await getDocs(query(collection(db, 'products'), limit(50)));
    for (const d of productsSnap.docs) {
      await deleteDoc(doc(db, 'products', d.id));
      deletedProducts++;
    }

    const storesSnap = await getDocs(query(collection(db, 'stores'), limit(50)));
    for (const d of storesSnap.docs) {
      await deleteDoc(doc(db, 'stores', d.id));
      deletedStores++;
    }

    const offersSnap = await getDocs(query(collection(db, 'offers'), limit(50)));
    for (const d of offersSnap.docs) {
      await deleteDoc(doc(db, 'offers', d.id));
      deletedOffers++;
    }

    const ordersSnap = await getDocs(query(collection(db, 'orders'), limit(50)));
    for (const d of ordersSnap.docs) {
      await deleteDoc(doc(db, 'orders', d.id));
      deletedOrders++;
    }
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, 'cleanup_all');
  }

  return { deletedStores, deletedProducts, deletedOffers, deletedOrders };
}

export async function deleteStoreAndProducts(storeId: string): Promise<void> {
  const remainingStores = getInstantStores().filter((s) => s.id !== storeId);
  saveLocalStores(remainingStores);

  try {
    const productsSnap = await getDocs(query(collection(db, 'products'), limit(50)));
    for (const d of productsSnap.docs) {
      if (d.data().storeId === storeId) {
        await deleteDoc(doc(db, 'products', d.id));
      }
    }
    await deleteDoc(doc(db, 'stores', storeId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `stores/${storeId}`);
  }
}

export async function seedInitialDatabase(): Promise<{
  storesCount: number;
  productsCount: number;
  offersCount: number;
}> {
  let storesCount = 0;
  let productsCount = 0;
  const offersCount = 0;

  saveLocalStores(INITIAL_STORES);

  try {
    for (const s of INITIAL_STORES) {
      await setDoc(doc(db, 'stores', s.id), stripUndefinedDeep(s), { merge: true });
      storesCount++;
    }
    for (const p of INITIAL_PRODUCTS) {
      await setDoc(doc(db, 'products', p.id), stripUndefinedDeep(p), { merge: true });
      productsCount++;
    }
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, 'seed_database');
    storesCount = INITIAL_STORES.length;
    productsCount = INITIAL_PRODUCTS.length;
  }

  return { storesCount, productsCount, offersCount };
}

export interface InstallLogEntry {
  id: string;
  platform: 'android' | 'ios' | 'desktop';
  deviceLabel: string;
  timestamp: string;
}

export interface AppAnalyticsStats {
  totalDownloads: number;
  androidInstalls: number;
  iosInstalls: number;
  desktopInstalls: number;
  standaloneLaunches: number;
  totalVisits: number;
  lastInstallAt?: string;
  recentInstalls?: InstallLogEntry[];
  updatedAt?: string;
}

export function detectClientPlatform(): {
  platform: 'android' | 'ios' | 'desktop';
  deviceLabel: string;
} {
  if (typeof window === 'undefined') {
    return { platform: 'desktop', deviceLabel: 'متصفح ويب' };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return { platform: 'ios', deviceLabel: 'iPhone / iOS Safari' };
  }
  if (/android/.test(ua)) {
    return { platform: 'android', deviceLabel: 'Android Chrome / PWA' };
  }
  return { platform: 'desktop', deviceLabel: 'Desktop (Windows / Mac)' };
}

export async function recordAppInstall(
  customPlatform?: 'android' | 'ios' | 'desktop'
): Promise<void> {
  try {
    const detected = detectClientPlatform();
    const platform = customPlatform || detected.platform;
    const deviceLabel = detected.deviceLabel;

    if (analytics) {
      logEvent(analytics, 'pwa_app_installed', { platform, deviceLabel });
    }

    if (!(await isCurrentUserAdmin())) return;

    const docRef = doc(db, 'settings', 'app_analytics');
    const fieldMap: Record<'android' | 'ios' | 'desktop', string> = {
      android: 'androidInstalls',
      ios: 'iosInstalls',
      desktop: 'desktopInstalls',
    };

    await setDoc(
      docRef,
      {
        totalDownloads: increment(1),
        [fieldMap[platform]]: increment(1),
        lastInstallAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // ignore
  }
}

export async function recordAppVisit(isStandalone: boolean): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    const sessionKey = 'orderak_session_recorded_v1';
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    if (!(await isCurrentUserAdmin())) return;

    const docRef = doc(db, 'settings', 'app_analytics');
    await setDoc(
      docRef,
      {
        totalVisits: increment(1),
        ...(isStandalone ? { standaloneLaunches: increment(1) } : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // ignore
  }
}

export function subscribeAppAnalytics(
  onUpdate: (stats: AppAnalyticsStats) => void
): () => void {
  const docRef = doc(db, 'settings', 'app_analytics');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as Partial<AppAnalyticsStats>;
        onUpdate({
          totalDownloads: d.totalDownloads ?? 0,
          androidInstalls: d.androidInstalls ?? 0,
          iosInstalls: d.iosInstalls ?? 0,
          desktopInstalls: d.desktopInstalls ?? 0,
          standaloneLaunches: d.standaloneLaunches ?? 0,
          totalVisits: d.totalVisits ?? 0,
          lastInstallAt: d.lastInstallAt,
          recentInstalls: d.recentInstalls ?? [],
          updatedAt: d.updatedAt,
        });
      } else {
        onUpdate({
          totalDownloads: 0,
          androidInstalls: 0,
          iosInstalls: 0,
          desktopInstalls: 0,
          standaloneLaunches: 0,
          totalVisits: 1,
          recentInstalls: [],
        });
      }
    },
    () => {
      onUpdate({
        totalDownloads: 0,
        androidInstalls: 0,
        iosInstalls: 0,
        desktopInstalls: 0,
        standaloneLaunches: 0,
        totalVisits: 1,
        recentInstalls: [],
      });
    }
  );
}

export async function measureDatabaseLatency(): Promise<number> {
  const start = performance.now();
  try {
    await getDoc(doc(db, 'settings', 'platform_settings'));
  } catch {
    // ignore
  }
  return Math.max(12, Math.round(performance.now() - start));
}
