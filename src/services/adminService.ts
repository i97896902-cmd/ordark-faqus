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
import { db, analytics } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import {
  Store,
  Product,
  Offer,
  Order,
  PlatformSettings,
  PaymentStatus,
  OrderStatus,
} from '../types';
import { INITIAL_STORES, INITIAL_PRODUCTS, INITIAL_OFFERS } from '../data/initialData';
import { normalizeOrder } from './orderService';
import { getInstantStores, saveLocalStores } from './storeService';
import { getInstantOffers } from './offerService';

const SETTINGS_CACHE_KEY = 'orderak_platform_settings_v1';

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

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const defaultSettings: PlatformSettings = {
    vodafoneCashNumber: '01034034220',
    instaPayAccount: 'orderak.faqous@instapay',
    orangeCashNumber: '',
    etisalatCashNumber: '',
    wePayNumber: '',
    walletRecipientName: 'إدارة أوردرك فاقوس',
    walletInstructions:
      'يرجى تحويل المبلغ بدقة مع كتابة رقم المرجع أو رفع صورة التحويل لسرعة اعتماد الطلب.',
  };

  try {
    const docRef = doc(db, 'settings', 'platform_settings');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as PlatformSettings;
      try {
        localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(data));
      } catch {
        // ignore
      }
      return data;
    }
  } catch {
    // ignore
  }

  try {
    const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (cached) return JSON.parse(cached) as PlatformSettings;
  } catch {
    // ignore
  }

  return defaultSettings;
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<void> {
  const payload = stripUndefinedDeep({
    ...settings,
    updatedAt: new Date().toISOString(),
  });

  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  try {
    const docRef = doc(db, 'settings', 'platform_settings');
    await setDoc(docRef, payload, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, 'settings/platform_settings');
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
  const subtotal = params.items.reduce((acc, it) => acc + it.totalPrice, 0);
  const total = Math.max(0, subtotal + params.deliveryFee - params.discount);

  const updateData: Partial<Order> = stripUndefinedDeep({
    items: params.items,
    subtotal,
    deliveryFee: params.deliveryFee,
    discount: params.discount,
    total,
    adminModified: true,
    adminModificationNotes:
      params.adminModificationNotes || 'تم تحديث تفاصيل الطلب من قبل الإدارة',
    updatedAt: now,
    ...(params.status ? { status: params.status } : {}),
  });

  try {
    const docRef = doc(db, 'orders', orderId);
    await setDoc(docRef, updateData, { merge: true });
    return fallbackBaseOrder
      ? normalizeOrder({ ...fallbackBaseOrder, ...updateData, id: orderId })
      : null;
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `orders/${orderId}`);
    return null;
  }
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
  let offersCount = 0;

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
    for (const o of INITIAL_OFFERS) {
      await setDoc(doc(db, 'offers', o.id), stripUndefinedDeep(o), { merge: true });
      offersCount++;
    }
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, 'seed_database');
    storesCount = INITIAL_STORES.length;
    productsCount = INITIAL_PRODUCTS.length;
    offersCount = INITIAL_OFFERS.length;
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

    if (analytics) {
      logEvent(analytics, 'pwa_app_installed', { platform, deviceLabel });
    }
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
