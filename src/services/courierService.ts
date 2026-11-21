import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { DeliveryCourier, CourierStatus, Order } from '../types';
import { normalizeOrder, verifyOrderDeliveryPin } from './orderService';

const COLLECTION_NAME = 'couriers';
const COURIERS_REGISTRY_DOC = 'couriers_registry';
const COURIERS_STORAGE_KEY = 'orderak_couriers_v2';
const DELETED_COURIER_IDS_KEY = 'orderak_deleted_courier_ids_v1';

export const LEGACY_DEMO_COURIER_IDS = new Set([
  'courier-1',
  'courier-2',
  'courier-3',
  'courier-4',
]);

export const DEFAULT_COURIER_EMAIL_DOMAINS = [
  'courier.orderak.com',
  'couriers.orderak.com',
  'delivery.orderak.com',
  'captain.orderak.com',
  'orderak-courier.com',
] as const;

export function getCourierEmailDomains(): string[] {
  const envRaw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_COURIER_EMAIL_DOMAINS
      ? String(import.meta.env.VITE_COURIER_EMAIL_DOMAINS)
      : '';
  const extra = envRaw
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_COURIER_EMAIL_DOMAINS, ...extra]));
}

export function isCourierEmailDomain(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  const atIndex = clean.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === clean.length - 1) return false;
  const domain = clean.slice(atIndex + 1);
  return getCourierEmailDomains().includes(domain);
}

export function buildDeterministicCourierId(email: string): string {
  const cleanEmail = email.toLowerCase().trim();
  const deterministicSuffix = cleanEmail
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `courier-${deterministicSuffix || 'user'}`;
}

export interface FaqousZoneLandmark {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  svgX: number;
  svgY: number;
}

export const FAQOUS_ZONES: FaqousZoneLandmark[] = [
  {
    id: 'doroos',
    name: 'شارع الدروس - ميدان التحرير',
    latitude: 30.7328,
    longitude: 31.7981,
    svgX: 300,
    svgY: 165,
  },
  {
    id: 'mansheya',
    name: 'حي المنشية الجديدة',
    latitude: 30.7362,
    longitude: 31.8015,
    svgX: 430,
    svgY: 95,
  },
  {
    id: 'saha',
    name: 'الساحة الشعبية - وسط البلد',
    latitude: 30.7295,
    longitude: 31.8022,
    svgX: 470,
    svgY: 255,
  },
  {
    id: 'balaseen',
    name: 'كفر البلاسي - طريق فاقوس',
    latitude: 30.7375,
    longitude: 31.7912,
    svgX: 120,
    svgY: 80,
  },
  {
    id: 'ahmed_helmy',
    name: 'شارع أحمد حلمي - المحطة',
    latitude: 30.7308,
    longitude: 31.7945,
    svgX: 195,
    svgY: 225,
  },
  {
    id: 'adawy',
    name: 'كفر العدوي - منطقة الكافيهات',
    latitude: 30.7351,
    longitude: 31.8048,
    svgX: 510,
    svgY: 75,
  },
  {
    id: 'mawkaf_masr',
    name: 'موقف مصر - المدخل الغربي',
    latitude: 30.7279,
    longitude: 31.7905,
    svgX: 95,
    svgY: 265,
  },
];

// All demo couriers removed — couriers are now added exclusively by the Admin via email
export const INITIAL_COURIERS: DeliveryCourier[] = [];

function loadDeletedCourierIds(): Set<string> {
  const base = new Set<string>(LEGACY_DEMO_COURIER_IDS);
  if (typeof window === 'undefined') return base;
  try {
    const raw = localStorage.getItem(DELETED_COURIER_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (typeof id === 'string') base.add(id);
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return base;
}

function saveDeletedCourierIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DELETED_COURIER_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

const deletedCourierIds = loadDeletedCourierIds();

function loadStoredCouriers(): DeliveryCourier[] {
  if (typeof window === 'undefined') return [...INITIAL_COURIERS];
  try {
    const raw = localStorage.getItem(COURIERS_STORAGE_KEY);
    if (!raw) return [...INITIAL_COURIERS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...INITIAL_COURIERS];
    return parsed.filter(
      (c: DeliveryCourier) => c && c.id && !deletedCourierIds.has(c.id)
    );
  } catch {
    return [...INITIAL_COURIERS];
  }
}

function persistCouriersToStorage(list: DeliveryCourier[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(COURIERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

let latestCouriersState: DeliveryCourier[] = loadStoredCouriers();
const courierListeners = new Set<(couriers: DeliveryCourier[]) => void>();

function notifyCourierListeners(): void {
  persistCouriersToStorage(latestCouriersState);
  const snapshot = [...latestCouriersState];
  courierListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  });
}

function mergeCouriersIntoState(incomingList: DeliveryCourier[]): void {
  const byId = new Map<string, DeliveryCourier>();
  const byEmail = new Map<string, string>();

  latestCouriersState.forEach((localCourier) => {
    if (!localCourier?.id || deletedCourierIds.has(localCourier.id)) return;
    byId.set(localCourier.id, localCourier);
    const em = localCourier.email?.toLowerCase().trim();
    if (em) byEmail.set(em, localCourier.id);
  });

  incomingList.forEach((remoteCourier) => {
    if (
      !remoteCourier?.id ||
      LEGACY_DEMO_COURIER_IDS.has(remoteCourier.id) ||
      deletedCourierIds.has(remoteCourier.id)
    ) {
      return;
    }
    const em = remoteCourier.email?.toLowerCase().trim();
    const existingIdForEmail = em ? byEmail.get(em) : undefined;
    if (existingIdForEmail && existingIdForEmail !== remoteCourier.id) {
      byId.delete(existingIdForEmail);
    }
    const prev = byId.get(remoteCourier.id);
    byId.set(remoteCourier.id, prev ? { ...prev, ...remoteCourier, id: remoteCourier.id } : remoteCourier);
    if (em) byEmail.set(em, remoteCourier.id);
  });

  latestCouriersState = Array.from(byId.values());
  notifyCourierListeners();
}

/**
 * Syncs non-GPS courier identity directory to settings/couriers_registry
 * so that any courier logging in on a new device immediately recognizes their email and role,
 * while live GPS coordinates remain strictly isolated in `couriers/{id}` (readable only by Admin & Leader).
 */
async function syncCouriersRegistryToSettings(list: DeliveryCourier[]): Promise<void> {
  try {
    const sanitizedRoster = list
      .filter((c) => c && c.id && !deletedCourierIds.has(c.id))
      .map((c) =>
        stripUndefinedDeep({
          id: c.id,
          code: c.code,
          name: c.name,
          phone: c.phone,
          email: c.email ? c.email.toLowerCase().trim() : '',
          isLeader: Boolean(c.isLeader),
          vehicleType: c.vehicleType || 'motorcycle',
          vehicleDescription: c.vehicleDescription || 'موتوسيكل توصيل',
          plateNumber: c.plateNumber || 'ش ر ق 1111',
          status: c.status || 'available',
          currentZone: c.currentZone || FAQOUS_ZONES[0]?.name || 'شارع الدروس - ميدان التحرير',
          latitude: FAQOUS_ZONES[0]?.latitude || 30.7328,
          longitude: FAQOUS_ZONES[0]?.longitude || 31.7981,
          completedDeliveriesCount: c.completedDeliveriesCount || 0,
          totalEarnings: c.totalEarnings || 0,
          rating: c.rating || 5.0,
          createdAt: c.createdAt || new Date().toISOString(),
        })
      );

    await setDoc(
      doc(db, 'settings', COURIERS_REGISTRY_DOC),
      {
        couriers: sanitizedRoster,
        deletedIds: Array.from(deletedCourierIds),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // Only Admin can write to settings/couriers_registry; ignore if called by non-admin
  }
}

export function findCourierByEmail(
  email?: string | null,
  couriersList?: DeliveryCourier[]
): DeliveryCourier | null {
  if (!email) return null;
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail) return null;
  const source =
    couriersList && couriersList.length > 0 ? couriersList : latestCouriersState;
  return (
    source.find((c) => c.email && c.email.toLowerCase().trim() === cleanEmail) || null
  );
}

/**
 * Queries Firestore directly for a courier matching `email` so that when a courier logs in
 * on a new phone/browser (where localStorage is empty), their courier profile is found immediately.
 */
export async function fetchCourierByEmailFromCloud(
  email?: string | null
): Promise<DeliveryCourier | null> {
  if (!email) return null;
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail) return null;

  const immediate = findCourierByEmail(cleanEmail);
  if (immediate) return immediate;

  // 1. Query couriers collection by exact email (allowed by firestore.rules for signed-in user)
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('email', '==', cleanEmail),
      limit(5)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const foundList: DeliveryCourier[] = [];
      snap.docs.forEach((d) => {
        if (!deletedCourierIds.has(d.id) && !LEGACY_DEMO_COURIER_IDS.has(d.id)) {
          foundList.push({ ...(d.data() as DeliveryCourier), id: d.id });
        }
      });
      if (foundList.length > 0) {
        mergeCouriersIntoState(foundList);
        return foundList[0] || null;
      }
    }
  } catch {
    // Fall back to settings/couriers_registry below
  }

  // 2. Check settings/couriers_registry (publicly readable identity roster without live GPS leak)
  try {
    const regSnap = await getDoc(doc(db, 'settings', COURIERS_REGISTRY_DOC));
    if (regSnap.exists()) {
      const data = regSnap.data() as {
        couriers?: DeliveryCourier[];
        deletedIds?: string[];
      };
      if (Array.isArray(data.deletedIds)) {
        data.deletedIds.forEach((id) => deletedCourierIds.add(id));
      }
      if (Array.isArray(data.couriers)) {
        mergeCouriersIntoState(data.couriers);
        const match = findCourierByEmail(cleanEmail);
        if (match) return match;
      }
    }
  } catch {
    // ignore
  }

  return findCourierByEmail(cleanEmail);
}

export function resolveFaqousZoneFromCoords(lat: number, lng: number): string {
  let closest = FAQOUS_ZONES[0];
  let minDistance = Infinity;

  for (const zone of FAQOUS_ZONES) {
    const dist = Math.hypot(zone.latitude - lat, zone.longitude - lng);
    if (dist < minDistance) {
      minDistance = dist;
      closest = zone;
    }
  }

  if (minDistance < 0.035 && closest) {
    return closest.name;
  }
  return `موقع GPS مباشر (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

export function coordsToFaqousMapXY(lat: number, lng: number): { x: number; y: number } {
  const normX = (lng - 31.789) / (31.8065 - 31.789);
  const normY = 1 - (lat - 30.726) / (30.739 - 30.726);

  const clampedX = Math.max(45, Math.min(555, Math.round(60 + normX * 485)));
  const clampedY = Math.max(40, Math.min(300, Math.round(45 + normY * 255)));

  return { x: clampedX, y: clampedY };
}

export function getInstantCouriers(): DeliveryCourier[] {
  return latestCouriersState;
}

export function subscribeCouriers(
  onUpdate: (couriers: DeliveryCourier[]) => void
): Unsubscribe {
  courierListeners.add(onUpdate);
  onUpdate([...latestCouriersState]);

  let isDisposed = false;
  let allCouriersUnsub: Unsubscribe | null = null;
  let selfCourierUnsub: Unsubscribe | null = null;

  // 1. Subscribe to settings/couriers_registry so courier emails added by Admin are always synced
  const registryUnsub = onSnapshot(
    doc(db, 'settings', COURIERS_REGISTRY_DOC),
    (docSnap) => {
      if (isDisposed || !docSnap.exists()) return;
      const data = docSnap.data() as {
        couriers?: DeliveryCourier[];
        deletedIds?: string[];
      };
      if (Array.isArray(data.deletedIds)) {
        data.deletedIds.forEach((id) => deletedCourierIds.add(id));
        saveDeletedCourierIds(deletedCourierIds);
      }
      if (Array.isArray(data.couriers)) {
        // Merge identity fields without overwriting fresher live GPS fields already in memory
        const mergedFromRegistry = data.couriers
          .filter((rc) => rc && rc.id && !deletedCourierIds.has(rc.id))
          .map((rc) => {
            const existing = latestCouriersState.find((c) => c.id === rc.id);
            if (!existing) return rc;
            return {
              ...rc,
              ...existing,
              email: rc.email || existing.email,
              name: existing.name || rc.name,
              isLeader: rc.isLeader !== undefined ? rc.isLeader : existing.isLeader,
            };
          });
        mergeCouriersIntoState(mergedFromRegistry);
      }
    },
    () => {}
  );

  const attachAuthAwareListeners = (userEmail?: string | null) => {
    if (isDisposed) return;

    if (allCouriersUnsub) {
      allCouriersUnsub();
      allCouriersUnsub = null;
    }
    if (selfCourierUnsub) {
      selfCourierUnsub();
      selfCourierUnsub = null;
    }

    const cleanEmail = userEmail ? userEmail.toLowerCase().trim() : '';

    // 2. Targeted listener for the signed-in user's own courier record by email
    if (cleanEmail) {
      const selfQuery = query(
        collection(db, COLLECTION_NAME),
        where('email', '==', cleanEmail),
        limit(5)
      );
      selfCourierUnsub = onSnapshot(
        selfQuery,
        (snapshot) => {
          const ownList: DeliveryCourier[] = [];
          snapshot.docs.forEach((d) => {
            if (!LEGACY_DEMO_COURIER_IDS.has(d.id) && !deletedCourierIds.has(d.id)) {
              ownList.push({ ...(d.data() as DeliveryCourier), id: d.id });
            }
          });
          if (ownList.length > 0) {
            mergeCouriersIntoState(ownList);
          }
        },
        () => {}
      );
    }

    // 3. Full collection listener (succeeds for Admin and Courier Leader)
    const allQuery = query(collection(db, COLLECTION_NAME), limit(50));
    allCouriersUnsub = onSnapshot(
      allQuery,
      (snapshot) => {
        const firestoreList: DeliveryCourier[] = [];
        const remoteIds = new Set<string>();
        snapshot.docs.forEach((d) => {
          if (LEGACY_DEMO_COURIER_IDS.has(d.id) || deletedCourierIds.has(d.id)) {
            deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
            return;
          }
          remoteIds.add(d.id);
          firestoreList.push({
            ...(d.data() as DeliveryCourier),
            id: d.id,
          });
        });

        // If Admin has local couriers in localStorage that aren't in Firestore yet, push them to Firestore
        const unsyncedLocal = latestCouriersState.filter(
          (lc) => lc && lc.id && !deletedCourierIds.has(lc.id) && !remoteIds.has(lc.id)
        );
        if (unsyncedLocal.length > 0) {
          unsyncedLocal.forEach((lc) => {
            setDoc(doc(db, COLLECTION_NAME, lc.id), stripUndefinedDeep(lc), { merge: true }).catch(
              () => {}
            );
          });
        }

        mergeCouriersIntoState(firestoreList);
        syncCouriersRegistryToSettings(latestCouriersState).catch(() => {});
      },
      () => {
        onUpdate([...latestCouriersState]);
      }
    );
  };

  attachAuthAwareListeners(auth.currentUser?.email);

  const authUnsub = onAuthStateChanged(auth, (user) => {
    if (isDisposed) return;
    attachAuthAwareListeners(user?.email);
  });

  return () => {
    isDisposed = true;
    courierListeners.delete(onUpdate);
    registryUnsub();
    authUnsub();
    if (allCouriersUnsub) allCouriersUnsub();
    if (selfCourierUnsub) selfCourierUnsub();
  };
}

export function subscribeSingleCourier(
  courierId: string,
  onUpdate: (courier: DeliveryCourier | null) => void
): Unsubscribe {
  const initial = latestCouriersState.find((c) => c.id === courierId) || null;
  onUpdate(initial);

  const localListener = (list: DeliveryCourier[]) => {
    onUpdate(list.find((c) => c.id === courierId) || null);
  };
  courierListeners.add(localListener);

  const firestoreUnsub = onSnapshot(
    doc(db, COLLECTION_NAME, courierId),
    (docSnap) => {
      if (docSnap.exists() && !deletedCourierIds.has(docSnap.id)) {
        onUpdate({ ...(docSnap.data() as DeliveryCourier), id: docSnap.id });
      } else {
        onUpdate(latestCouriersState.find((c) => c.id === courierId) || null);
      }
    },
    () => {
      onUpdate(latestCouriersState.find((c) => c.id === courierId) || null);
    }
  );

  return () => {
    courierListeners.delete(localListener);
    firestoreUnsub();
  };
}

export async function saveCourier(courier: DeliveryCourier): Promise<DeliveryCourier> {
  const cleanEmail = courier.email ? courier.email.toLowerCase().trim() : undefined;
  const updated: DeliveryCourier = stripUndefinedDeep({
    ...courier,
    email: cleanEmail,
    lastLocationUpdate: courier.lastLocationUpdate || new Date().toISOString(),
    createdAt: courier.createdAt || new Date().toISOString(),
  });

  deletedCourierIds.delete(updated.id);
  saveDeletedCourierIds(deletedCourierIds);

  const existingIndex = latestCouriersState.findIndex(
    (c) =>
      c.id === updated.id ||
      (cleanEmail && c.email && c.email.toLowerCase().trim() === cleanEmail)
  );
  if (existingIndex >= 0) {
    const existingId = latestCouriersState[existingIndex]?.id || updated.id;
    updated.id = existingId;
    latestCouriersState = latestCouriersState.map((c, idx) =>
      idx === existingIndex ? { ...c, ...updated, id: existingId } : c
    );
  } else {
    latestCouriersState = [...latestCouriersState, updated];
  }
  notifyCourierListeners();

  try {
    await setDoc(doc(db, COLLECTION_NAME, updated.id), updated, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.WRITE, `${COLLECTION_NAME}/${updated.id}`);
  }

  await syncCouriersRegistryToSettings(latestCouriersState);
  return updated;
}

export async function addCourierByEmail(
  email: string,
  extra?: {
    name?: string;
    phone?: string;
    vehicleDescription?: string;
    plateNumber?: string;
    zoneName?: string;
    isLeader?: boolean;
  }
): Promise<DeliveryCourier> {
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح لحساب جوجل');
  }

  const existing = findCourierByEmail(cleanEmail);
  if (existing) {
    const merged: DeliveryCourier = {
      ...existing,
      name: extra?.name?.trim() || existing.name,
      phone: extra?.phone?.trim() || existing.phone,
      email: cleanEmail,
      vehicleDescription: extra?.vehicleDescription?.trim() || existing.vehicleDescription,
      isLeader: extra?.isLeader !== undefined ? extra.isLeader : existing.isLeader,
    };
    return saveCourier(merged);
  }

  const emailPrefix = cleanEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'جديد';
  const defaultName = extra?.name?.trim()
    ? extra.name.trim().startsWith('كابتن')
      ? extra.name.trim()
      : `كابتن ${extra.name.trim()}`
    : `كابتن ${emailPrefix}`;

  const zoneObj =
    FAQOUS_ZONES.find((z) => z.name === extra?.zoneName) ||
    FAQOUS_ZONES[0] || {
      name: 'شارع الدروس - ميدان التحرير',
      latitude: 30.7328,
      longitude: 31.7981,
    };

  const created: DeliveryCourier = {
    id: buildDeterministicCourierId(cleanEmail),
    code: `CAP-${101 + latestCouriersState.length}`,
    name: defaultName,
    phone: extra?.phone?.trim() || '01000000000',
    email: cleanEmail,
    isLeader: Boolean(extra?.isLeader),
    vehicleType: 'motorcycle',
    vehicleDescription: extra?.vehicleDescription?.trim() || 'موتوسيكل توصيل',
    plateNumber: extra?.plateNumber?.trim() || 'ش ر ق 1111',
    status: 'available',
    currentZone: zoneObj.name,
    latitude: zoneObj.latitude,
    longitude: zoneObj.longitude,
    speedKmh: 0,
    accuracyMeters: 10,
    isLiveGpsActive: false,
    completedDeliveriesCount: 0,
    totalEarnings: 0,
    rating: 5.0,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  return saveCourier(created);
}

/**
 * Ensures a user signing up / logging in with a dedicated courier email domain
 * has an active courier record in state and Firestore so they are immediately
 * treated as a courier (never a regular customer).
 */
export async function ensureCourierProfileForDomainUser(
  email?: string | null,
  displayName?: string | null,
  phoneNumber?: string | null
): Promise<DeliveryCourier | null> {
  if (!email || !isCourierEmailDomain(email)) return null;
  const cleanEmail = email.toLowerCase().trim();
  const existing = findCourierByEmail(cleanEmail);
  if (existing) return existing;

  const emailPrefix = cleanEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'جديد';
  const rawName = displayName?.trim() || emailPrefix;
  const formattedName = rawName.startsWith('كابتن') ? rawName : `كابتن ${rawName}`;
  const defaultZone = FAQOUS_ZONES[0] || {
    name: 'شارع الدروس - ميدان التحرير',
    latitude: 30.7328,
    longitude: 31.7981,
  };

  const courierId = buildDeterministicCourierId(cleanEmail);
  const created: DeliveryCourier = stripUndefinedDeep({
    id: courierId,
    code: `CAP-${101 + latestCouriersState.length}`,
    name: formattedName,
    phone: phoneNumber?.trim() || '01000000000',
    email: cleanEmail,
    isLeader: false,
    vehicleType: 'motorcycle',
    vehicleDescription: 'موتوسيكل توصيل',
    plateNumber: 'ش ر ق 1111',
    status: 'available',
    currentZone: defaultZone.name,
    latitude: defaultZone.latitude,
    longitude: defaultZone.longitude,
    speedKmh: 0,
    accuracyMeters: 10,
    isLiveGpsActive: false,
    completedDeliveriesCount: 0,
    totalEarnings: 0,
    rating: 5.0,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  deletedCourierIds.delete(created.id);
  saveDeletedCourierIds(deletedCourierIds);
  mergeCouriersIntoState([created]);

  try {
    await setDoc(doc(db, COLLECTION_NAME, created.id), created, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, `${COLLECTION_NAME}/${created.id}`);
  }

  return findCourierByEmail(cleanEmail) || created;
}

export async function setCourierLeaderRole(
  courierId: string,
  isLeader: boolean
): Promise<DeliveryCourier | null> {
  const existing = latestCouriersState.find((c) => c.id === courierId);
  if (!existing) return null;

  return saveCourier({
    ...existing,
    isLeader,
    lastLocationUpdate: new Date().toISOString(),
  });
}

export async function syncCourierGoogleProfile(
  email?: string | null,
  googleDisplayName?: string | null,
  googlePhone?: string | null
): Promise<DeliveryCourier | null> {
  if (!email) return null;
  const matched = findCourierByEmail(email);
  if (!matched) return null;

  const cleanEmailPrefix = email.toLowerCase().trim().split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  const hasPlaceholderName =
    !matched.name ||
    matched.name === `كابتن ${cleanEmailPrefix}` ||
    matched.name.includes('@');

  const nextName =
    hasPlaceholderName && googleDisplayName?.trim()
      ? googleDisplayName.trim().startsWith('كابتن')
        ? googleDisplayName.trim()
        : `كابتن ${googleDisplayName.trim()}`
      : matched.name;

  const nextPhone =
    (!matched.phone || matched.phone === '01000000000') && googlePhone?.trim()
      ? googlePhone.trim()
      : matched.phone;

  if (nextName !== matched.name || nextPhone !== matched.phone) {
    const now = new Date().toISOString();
    latestCouriersState = latestCouriersState.map((c) =>
      c.id === matched.id
        ? { ...c, name: nextName, phone: nextPhone, lastLocationUpdate: now }
        : c
    );
    notifyCourierListeners();
    try {
      await updateDoc(doc(db, COLLECTION_NAME, matched.id), {
        name: nextName,
        phone: nextPhone,
        lastLocationUpdate: now,
      });
    } catch {
      // ignore if doc is only in registry so far
    }
    return latestCouriersState.find((c) => c.id === matched.id) || matched;
  }

  return matched;
}

export async function updateCourierEmailAndDetails(
  courierId: string,
  updates: {
    email?: string;
    name?: string;
    phone?: string;
    vehicleDescription?: string;
    plateNumber?: string;
    isLeader?: boolean;
  }
): Promise<void> {
  const existing = latestCouriersState.find((c) => c.id === courierId);
  if (!existing) return;

  const cleanEmail =
    updates.email !== undefined ? updates.email.toLowerCase().trim() : existing.email;

  await saveCourier({
    ...existing,
    ...updates,
    email: cleanEmail || '',
    lastLocationUpdate: new Date().toISOString(),
  });
}

export async function updateCourierLocationAndStatus(
  courierId: string,
  updates: {
    latitude?: number;
    longitude?: number;
    currentZone?: string;
    speedKmh?: number;
    accuracyMeters?: number;
    isLiveGpsActive?: boolean;
    status?: CourierStatus;
  },
  activeOrder?: Order | null
): Promise<void> {
  const now = new Date().toISOString();
  const existing = latestCouriersState.find((c) => c.id === courierId);

  const payload = stripUndefinedDeep({
    ...updates,
    lastLocationUpdate: now,
  });

  if (existing) {
    latestCouriersState = latestCouriersState.map((c) =>
      c.id === courierId ? { ...c, ...payload } : c
    );
    notifyCourierListeners();
  }

  const targetOrderId = activeOrder?.id || existing?.activeOrderId;
  const isOrderActiveForTracking =
    !activeOrder || !['delivered', 'cancelled', 'rejected'].includes(activeOrder.status);

  if (targetOrderId && existing && isOrderActiveForTracking) {
    const updatedLat = updates.latitude ?? existing.latitude;
    const updatedLng = updates.longitude ?? existing.longitude;
    const updatedZone = updates.currentZone ?? existing.currentZone;
    const orderTrackPatch = stripUndefinedDeep({
      courierTrack: {
        name: existing.name,
        phone: existing.phone,
        vehicle: existing.vehicleDescription,
        currentZone: updatedZone,
        estimatedMinutesRemaining: 12,
        latitude: updatedLat,
        longitude: updatedLng,
        lastUpdated: now,
        isLiveGps: updates.isLiveGpsActive ?? existing.isLiveGpsActive,
      },
    });

    try {
      await updateDoc(doc(db, 'orders', targetOrderId), { ...orderTrackPatch });
    } catch {
      // ignore
    }
  }

  try {
    await setDoc(doc(db, COLLECTION_NAME, courierId), payload, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${courierId}`);
  }
}

export async function assignCourierToOrder(
  order: Order,
  courier: DeliveryCourier,
  autoSetOutForDelivery = false
): Promise<Order | null> {
  const now = new Date().toISOString();
  const nextStatus = autoSetOutForDelivery ? 'out_for_delivery' : order.status;
  const noteText = autoSetOutForDelivery
    ? `تم تسليم الطلب للمندوب (${courier.name}) وهو الآن في الطريق إليك`
    : `تم تعيين الكابتن ${courier.name} لتوصيل طلبك`;

  const orderUpdate: Partial<Order> = stripUndefinedDeep({
    courierId: courier.id,
    courierName: courier.name,
    courierPhone: courier.phone,
    status: nextStatus,
    statusNotes: noteText,
    courierTrack: {
      name: courier.name,
      phone: courier.phone,
      vehicle: courier.vehicleDescription,
      currentZone: courier.currentZone,
      estimatedMinutesRemaining: 15,
      latitude: courier.latitude,
      longitude: courier.longitude,
      lastUpdated: now,
      isLiveGps: courier.isLiveGpsActive,
    },
    statusHistory: [
      ...(order.statusHistory || []),
      stripUndefinedDeep({
        status: nextStatus,
        previousStatus: order.status !== nextStatus ? order.status : undefined,
        timestamp: now,
        note: noteText,
        actor: 'courier' as const,
      }),
    ],
    updatedAt: now,
  });

  latestCouriersState = latestCouriersState.map((c) =>
    c.id === courier.id
      ? {
          ...c,
          status: 'busy',
          activeOrderId: order.id,
          activeOrderNumber: order.orderNumber,
          lastLocationUpdate: now,
        }
      : c
  );
  notifyCourierListeners();

  try {
    await setDoc(doc(db, 'orders', order.id), orderUpdate, { merge: true });
    await setDoc(
      doc(db, COLLECTION_NAME, courier.id),
      {
        status: 'busy',
        activeOrderId: order.id,
        activeOrderNumber: order.orderNumber,
        lastLocationUpdate: now,
      },
      { merge: true }
    );
    return normalizeOrder({ ...order, ...orderUpdate });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `orders/${order.id}`);
    return null;
  }
}

export async function completeOrderByCourier(
  order: Order,
  courier: DeliveryCourier,
  verifiedPin?: string
): Promise<Order | null> {
  if (!verifiedPin || !verifiedPin.trim()) {
    throw new Error('يرجى إدخال كود تأكيد الاستلام المكون من 4 أرقام');
  }

  const check = await verifyOrderDeliveryPin(order.id, verifiedPin);
  if (!check.valid) {
    throw new Error(check.error || 'كود تأكيد الاستلام غير صحيح');
  }

  const now = new Date().toISOString();
  const noteText = `تم توصيل الطلب بنجاح بواسطة ${courier.name}`;

  const orderUpdate: Partial<Order> = stripUndefinedDeep({
    status: 'delivered',
    paymentStatus: 'paid',
    statusNotes: noteText,
    deliveryPinVerified: true,
    deliveryPinVerifiedAt: now,
    statusHistory: [
      ...(order.statusHistory || []),
      stripUndefinedDeep({
        status: 'delivered' as const,
        previousStatus: order.status !== 'delivered' ? order.status : undefined,
        timestamp: now,
        note: noteText,
        actor: 'courier' as const,
      }),
    ],
    updatedAt: now,
  });

  return normalizeOrder({ ...order, ...orderUpdate });
}

export async function deleteCourierById(courierId: string): Promise<void> {
  deletedCourierIds.add(courierId);
  saveDeletedCourierIds(deletedCourierIds);

  latestCouriersState = latestCouriersState.filter((c) => c.id !== courierId);
  notifyCourierListeners();

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, courierId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${courierId}`);
  }
  await syncCouriersRegistryToSettings(latestCouriersState);
}

export async function clearAllCouriers(): Promise<void> {
  const idsToRemove = latestCouriersState.map((c) => c.id);
  idsToRemove.forEach((id) => deletedCourierIds.add(id));
  saveDeletedCourierIds(deletedCourierIds);

  latestCouriersState = [];
  notifyCourierListeners();

  await Promise.all(
    idsToRemove.map(async (id) => {
      try {
        await deleteDoc(doc(db, COLLECTION_NAME, id));
      } catch {
        // ignore
      }
    })
  );
  await syncCouriersRegistryToSettings(latestCouriersState);
}
