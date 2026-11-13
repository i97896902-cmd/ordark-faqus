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

export const INITIAL_COURIERS: DeliveryCourier[] = [
  {
    id: 'courier-1',
    code: 'CAP-101',
    name: 'كابتن محمود الشناوي',
    phone: '01034034220',
    email: 'mahmoud.cap101@gmail.com',
    vehicleType: 'motorcycle',
    vehicleDescription: 'موتوسيكل هوجان 250 أسود',
    plateNumber: 'ش ر ق 4512',
    status: 'available',
    currentZone: 'شارع الدروس - ميدان التحرير',
    latitude: 30.7328,
    longitude: 31.7981,
    speedKmh: 28,
    accuracyMeters: 8,
    isLiveGpsActive: true,
    completedDeliveriesCount: 148,
    totalEarnings: 2960,
    rating: 4.9,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'courier-2',
    code: 'CAP-102',
    name: 'كابتن أحمد السيد الشرقاوي',
    phone: '01012345678',
    email: 'ahmed.cap102@gmail.com',
    vehicleType: 'scooter',
    vehicleDescription: 'سكوتر حوا مارينو أحمر سريع',
    plateNumber: 'ش ر ق 8821',
    status: 'busy',
    currentZone: 'حي المنشية الجديدة',
    latitude: 30.7362,
    longitude: 31.8015,
    speedKmh: 34,
    accuracyMeters: 6,
    isLiveGpsActive: true,
    completedDeliveriesCount: 112,
    totalEarnings: 2240,
    rating: 4.8,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: '2026-02-01T12:00:00.000Z',
  },
  {
    id: 'courier-3',
    code: 'CAP-103',
    name: 'كابتن مصطفى عبد الرحمن',
    phone: '01287654321',
    email: 'mostafa.cap103@gmail.com',
    vehicleType: 'motorcycle',
    vehicleDescription: 'موتوسيكل دايون 4 أزرق',
    plateNumber: 'ش ر ق 3190',
    status: 'available',
    currentZone: 'الساحة الشعبية - وسط البلد',
    latitude: 30.7295,
    longitude: 31.8022,
    speedKmh: 0,
    accuracyMeters: 10,
    isLiveGpsActive: true,
    completedDeliveriesCount: 94,
    totalEarnings: 1880,
    rating: 4.9,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: '2026-02-10T09:30:00.000Z',
  },
  {
    id: 'courier-4',
    code: 'CAP-104',
    name: 'كابتن كريم فوزي',
    phone: '01122334455',
    email: 'karim.cap104@gmail.com',
    vehicleType: 'motorcycle',
    vehicleDescription: 'موتوسيكل بوكسر هندي أسود',
    plateNumber: 'ش ر ق 6044',
    status: 'available',
    currentZone: 'شارع أحمد حلمي - المحطة',
    latitude: 30.7308,
    longitude: 31.7945,
    speedKmh: 22,
    accuracyMeters: 12,
    isLiveGpsActive: false,
    completedDeliveriesCount: 67,
    totalEarnings: 1340,
    rating: 4.7,
    lastLocationUpdate: new Date().toISOString(),
    createdAt: '2026-03-01T14:00:00.000Z',
  },
];

let latestCouriersState: DeliveryCourier[] = [...INITIAL_COURIERS];

export function findCourierByEmail(
  email?: string | null,
  couriersList?: DeliveryCourier[]
): DeliveryCourier | null {
  if (!email) return null;
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail) return null;
  const source = couriersList && couriersList.length > 0 ? couriersList : latestCouriersState;
  return source.find((c) => c.email && c.email.toLowerCase().trim() === cleanEmail) || null;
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
  onUpdate(latestCouriersState);

  const q = query(collection(db, COLLECTION_NAME), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate(latestCouriersState);
        return;
      }
      const list = snapshot.docs.map((d) => ({
        ...(d.data() as DeliveryCourier),
        id: d.id,
      }));
      latestCouriersState = list;
      onUpdate(list);
    },
    () => {
      onUpdate(latestCouriersState);
    }
  );
}

export function subscribeSingleCourier(
  courierId: string,
  onUpdate: (courier: DeliveryCourier | null) => void
): Unsubscribe {
  const initial = latestCouriersState.find((c) => c.id === courierId) || null;
  onUpdate(initial);

  return onSnapshot(
    doc(db, COLLECTION_NAME, courierId),
    (docSnap) => {
      if (docSnap.exists()) {
        onUpdate({ ...(docSnap.data() as DeliveryCourier), id: docSnap.id });
      } else {
        onUpdate(latestCouriersState.find((c) => c.id === courierId) || null);
      }
    },
    () => {
      onUpdate(latestCouriersState.find((c) => c.id === courierId) || null);
    }
  );
}

export async function saveCourier(courier: DeliveryCourier): Promise<DeliveryCourier> {
  const cleanEmail = courier.email ? courier.email.toLowerCase().trim() : undefined;
  const updated: DeliveryCourier = stripUndefinedDeep({
    ...courier,
    email: cleanEmail,
    lastLocationUpdate: courier.lastLocationUpdate || new Date().toISOString(),
    createdAt: courier.createdAt || new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, COLLECTION_NAME, updated.id), updated, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.WRITE, `${COLLECTION_NAME}/${updated.id}`);
  }
  return updated;
}

export async function updateCourierEmailAndDetails(
  courierId: string,
  updates: {
    email?: string;
    name?: string;
    phone?: string;
    vehicleDescription?: string;
    plateNumber?: string;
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
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, courierId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${courierId}`);
  }
}
