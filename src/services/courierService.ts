import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { DeliveryCourier, CourierStatus, Order } from '../types';
import { normalizeOrder, verifyOrderDeliveryPin } from './orderService';

const COLLECTION_NAME = 'couriers';
const COURIERS_STORAGE_KEY = 'orderak_couriers_v2';
const DELETED_COURIER_IDS_KEY = 'orderak_deleted_courier_ids_v1';

export const LEGACY_DEMO_COURIER_IDS = new Set([
  'courier-1',
  'courier-2',
  'courier-3',
  'courier-4',
]);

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

  const q = query(collection(db, COLLECTION_NAME), limit(50));
  const firestoreUnsub = onSnapshot(
    q,
    (snapshot) => {
      const firestoreList: DeliveryCourier[] = [];
      snapshot.docs.forEach((d) => {
        if (LEGACY_DEMO_COURIER_IDS.has(d.id) || deletedCourierIds.has(d.id)) {
          // Purge legacy demo couriers or explicitly deleted couriers from Firestore
          deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
          return;
        }
        firestoreList.push({
          ...(d.data() as DeliveryCourier),
          id: d.id,
        });
      });

      // Merge local unsynced couriers (that aren't deleted) with Firestore couriers
      const byId = new Map<string, DeliveryCourier>();
      latestCouriersState.forEach((localCourier) => {
        if (!deletedCourierIds.has(localCourier.id)) {
          byId.set(localCourier.id, localCourier);
        }
      });
      firestoreList.forEach((remoteCourier) => {
        if (!deletedCourierIds.has(remoteCourier.id)) {
          byId.set(remoteCourier.id, remoteCourier);
        }
      });

      latestCouriersState = Array.from(byId.values());
      notifyCourierListeners();
    },
    () => {
      onUpdate([...latestCouriersState]);
    }
  );

  return () => {
    courierListeners.delete(onUpdate);
    firestoreUnsub();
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
    latestCouriersState = latestCouriersState.map((c, idx) =>
      idx === existingIndex ? { ...c, ...updated, id: c.id } : c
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
    id: `courier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    return saveCourier({
      ...matched,
      name: nextName,
      phone: nextPhone,
    });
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
}
