import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db, isCurrentUserAdmin } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { CustomerGpsLocation, CustomerProfileRecord, Order } from '../types';
import { COLLECTIONS, EGYPT_PHONE_REGEX, sanitizeUserText } from '../../shared';
import { isEgyptBoundingCoords } from '../utils/browserGeolocation';

const PROFILES_STORAGE_KEY = 'orderak_customer_profiles_v1';
const ERASED_PHONES_STORAGE_KEY = 'orderak_erased_customer_phones_v1';
const FALLBACK_ORDERS_STORAGE_KEY = 'orderak_fallback_orders_v1';
export const CUSTOMER_PROFILES_UPDATED_EVENT = 'orderak-customer-profiles-updated';

interface ErasedPhoneRecord {
  phone: string;
  erasedAt: string;
}

export function normalizeCustomerPhone(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let converted = '';
  for (const ch of String(input || '')) {
    const arIdx = arabicDigits.indexOf(ch);
    const faIdx = persianDigits.indexOf(ch);
    if (arIdx !== -1) converted += String(arIdx);
    else if (faIdx !== -1) converted += String(faIdx);
    else converted += ch;
  }
  let digits = converted.replace(/\D/g, '');
  if (digits.startsWith('0020')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('20') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  } else if (digits.length === 10 && /^1[0125]\d{8}$/.test(digits)) {
    digits = '0' + digits;
  }
  return digits;
}

export function isValidCustomerPhoneKey(phone: string): boolean {
  return EGYPT_PHONE_REGEX.test(phone);
}

export function formatOrderDeliveryAddress(address: Order['deliveryAddress']): string {
  if (typeof address === 'string') {
    return sanitizeUserText(address, 400) || 'فاقوس';
  }
  if (address && typeof address === 'object') {
    const parts = [
      address.city,
      address.district,
      address.street,
      address.building,
      address.details,
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' - ');
    return sanitizeUserText(parts, 400) || 'فاقوس';
  }
  return 'فاقوس';
}

export function isOrderPiiErased(order: Partial<Order>): boolean {
  const phone = String(order.customerPhone || '').trim();
  const name = String(order.customerName || '').trim();
  return phone === 'محذوف' || name === 'تم مسح البيانات';
}

function readLocalProfiles(): CustomerProfileRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is CustomerProfileRecord =>
        Boolean(p && typeof p === 'object' && typeof p.phone === 'string' && isValidCustomerPhoneKey(p.phone))
    );
  } catch {
    return [];
  }
}

function writeLocalProfiles(profiles: CustomerProfileRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...profiles]
      .sort((a, b) => new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime())
      .slice(0, 300);
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(CUSTOMER_PROFILES_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function readErasedCustomerRegistry(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ERASED_PHONES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const rec: Record<string, string> = {};
      for (const item of parsed as ErasedPhoneRecord[]) {
        if (item?.phone && item?.erasedAt) rec[item.phone] = item.erasedAt;
      }
      return rec;
    }
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, string>;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeErasedCustomerRegistry(registry: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ERASED_PHONES_STORAGE_KEY, JSON.stringify(registry));
  } catch {
    // ignore
  }
}

function clearGuestLocalContactIfMatches(phone: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem('orderak_guest_contact_v1');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.phone && normalizeCustomerPhone(String(parsed.phone)) === phone) {
      window.localStorage.removeItem('orderak_guest_contact_v1');
    }
  } catch {
    // ignore
  }
}

function sanitizeGpsLocation(coords?: CustomerGpsLocation): CustomerGpsLocation | undefined {
  if (!coords || coords.consentGranted !== true) return undefined;
  if (!isEgyptBoundingCoords(Number(coords.lat), Number(coords.lng))) return undefined;
  return {
    lat: Number(Number(coords.lat).toFixed(6)),
    lng: Number(Number(coords.lng).toFixed(6)),
    accuracyMeters:
      Number.isFinite(Number(coords.accuracyMeters)) && Number(coords.accuracyMeters) >= 0
        ? Math.round(Number(coords.accuracyMeters))
        : 25,
    capturedAt: coords.capturedAt || new Date().toISOString(),
    consentGranted: true,
  };
}

/**
 * Pure merge helper: uses normalized Egyptian phone as primary key so repeat orders
 * with the same mobile number always merge into a single customer profile.
 */
export function mergeCustomerProfiles(
  storedProfiles: CustomerProfileRecord[],
  orders: Order[],
  erasedRegistry: Record<string, string> = {}
): CustomerProfileRecord[] {
  const byPhone = new Map<string, CustomerProfileRecord>();

  // 1. Seed from stored Firestore/local profiles (respecting erasure timestamps)
  for (const prof of storedProfiles) {
    const phone = normalizeCustomerPhone(prof.phone);
    if (!isValidCustomerPhoneKey(phone)) continue;
    const erasedAt = erasedRegistry[phone];
    if (erasedAt && new Date(prof.lastOrderAt || prof.updatedAt).getTime() <= new Date(erasedAt).getTime()) {
      continue;
    }
    byPhone.set(phone, {
      ...prof,
      phone,
      name: sanitizeUserText(prof.name, 120) || 'عميل اوردارك',
      address: sanitizeUserText(prof.address, 400) || 'فاقوس',
      gpsLocation: sanitizeGpsLocation(prof.gpsLocation),
      locationConsentGranted: Boolean(prof.locationConsentGranted && sanitizeGpsLocation(prof.gpsLocation)),
      ordersCount: Math.max(0, Number(prof.ordersCount) || 0),
      totalSpent: Math.max(0, Number(prof.totalSpent) || 0),
    });
  }

  // 2. Group orders by primary key (normalized phone), sorted oldest -> newest so latest fields win
  const ordersByPhone = new Map<string, Order[]>();
  const sortedOrders = [...orders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const order of sortedOrders) {
    if (!order || isOrderPiiErased(order)) continue;
    const phone = normalizeCustomerPhone(order.customerPhone || '');
    if (!isValidCustomerPhoneKey(phone)) continue;
    const erasedAt = erasedRegistry[phone];
    if (erasedAt && new Date(order.createdAt).getTime() <= new Date(erasedAt).getTime()) {
      continue;
    }
    const bucket = ordersByPhone.get(phone);
    if (bucket) bucket.push(order);
    else ordersByPhone.set(phone, [order]);
  }

  // 3. Reconcile each customer's profile deterministically from their orders + stored metadata
  for (const [phone, custOrders] of ordersByPhone.entries()) {
    const existing = byPhone.get(phone);
    const validOrders = custOrders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'rejected'
    );
    const countedOrders = validOrders.length > 0 ? validOrders : custOrders;
    const derivedCount = validOrders.length;
    const derivedTotalSpent = validOrders.reduce(
      (sum, o) => sum + (Math.max(0, Number(o.total) || 0)),
      0
    );

    const latestOrder = countedOrders[countedOrders.length - 1] || custOrders[custOrders.length - 1];
    const earliestOrder = custOrders[0] || latestOrder;
    if (!latestOrder || !earliestOrder) continue;

    // Pick most recent GPS consent record across all orders or stored profile
    let latestGps = existing?.gpsLocation;
    let latestGpsTime = latestGps?.capturedAt ? new Date(latestGps.capturedAt).getTime() : 0;

    for (const o of custOrders) {
      const sanitized = sanitizeGpsLocation(o.deliveryCoordinates);
      if (sanitized) {
        const ts = new Date(sanitized.capturedAt || o.createdAt).getTime();
        if (ts >= latestGpsTime) {
          latestGps = sanitized;
          latestGpsTime = ts;
        }
      }
    }

    const latestOrderTime = new Date(latestOrder.createdAt).getTime();
    const existingTime = existing ? new Date(existing.lastOrderAt).getTime() : 0;
    const orderIsNewerOrEqual = !existing || latestOrderTime >= existingTime;

    const resolvedName =
      orderIsNewerOrEqual
        ? sanitizeUserText(latestOrder.customerName, 120) || existing?.name || 'عميل اوردارك'
        : existing?.name || sanitizeUserText(latestOrder.customerName, 120) || 'عميل اوردارك';

    const resolvedAddress =
      orderIsNewerOrEqual
        ? formatOrderDeliveryAddress(latestOrder.deliveryAddress) || existing?.address || 'فاقوس'
        : existing?.address || formatOrderDeliveryAddress(latestOrder.deliveryAddress) || 'فاقوس';

    const ordersCount =
      existing && existing.ordersCount > derivedCount && existingTime > latestOrderTime
        ? existing.ordersCount
        : derivedCount;
    const totalSpent =
      existing && existing.ordersCount > derivedCount && existingTime > latestOrderTime
        ? existing.totalSpent
        : derivedTotalSpent;

    byPhone.set(phone, stripUndefinedDeep({
      phone,
      name: resolvedName,
      address: resolvedAddress,
      gpsLocation: latestGps,
      locationConsentGranted: Boolean(latestGps?.consentGranted),
      ordersCount,
      totalSpent: Math.round(totalSpent * 100) / 100,
      lastOrderAt: orderIsNewerOrEqual ? latestOrder.createdAt : existing!.lastOrderAt,
      lastOrderId: orderIsNewerOrEqual ? latestOrder.id : existing?.lastOrderId,
      lastOrderNumber: orderIsNewerOrEqual ? latestOrder.orderNumber : existing?.lastOrderNumber,
      createdAt: existing?.createdAt || earliestOrder.createdAt,
      updatedAt: orderIsNewerOrEqual
        ? latestOrder.updatedAt || latestOrder.createdAt
        : existing?.updatedAt || latestOrder.createdAt,
    }));
  }

  return Array.from(byPhone.values()).sort(
    (a, b) => new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime()
  );
}

/**
 * Merges a newly placed order into the customer's profile keyed by phone number
 * (in local fallback cache and Firestore /customer_profiles/{phone}).
 */
export async function upsertCustomerProfileFromOrder(
  order: Order
): Promise<CustomerProfileRecord | null> {
  if (!order || isOrderPiiErased(order)) return null;
  const phone = normalizeCustomerPhone(order.customerPhone || '');
  if (!isValidCustomerPhoneKey(phone)) return null;

  const nowIso = new Date().toISOString();
  const safeName = sanitizeUserText(order.customerName, 120) || 'عميل اوردارك';
  const safeAddress = formatOrderDeliveryAddress(order.deliveryAddress);
  const safeGps = sanitizeGpsLocation(order.deliveryCoordinates);
  const isValidOrderForSpend = order.status !== 'cancelled' && order.status !== 'rejected';
  const orderTotal = isValidOrderForSpend ? Math.max(0, Number(order.total) || 0) : 0;
  const orderCountDelta = isValidOrderForSpend ? 1 : 0;

  // Clear any prior erasure marker only for orders strictly after erasure
  const erasedReg = readErasedCustomerRegistry();
  if (erasedReg[phone] && new Date(order.createdAt).getTime() > new Date(erasedReg[phone]).getTime()) {
    delete erasedReg[phone];
    writeErasedCustomerRegistry(erasedReg);
  }

  // Update local profile store keyed by phone
  const localList = readLocalProfiles();
  const existingIdx = localList.findIndex((p) => p.phone === phone);
  const existing = existingIdx >= 0 ? localList[existingIdx] : undefined;

  const mergedProfile: CustomerProfileRecord = stripUndefinedDeep({
    phone,
    name: safeName,
    address: safeAddress,
    gpsLocation: safeGps || existing?.gpsLocation,
    locationConsentGranted: Boolean(safeGps?.consentGranted || existing?.locationConsentGranted),
    ordersCount: (existing?.ordersCount || 0) + orderCountDelta,
    totalSpent: Math.round(((existing?.totalSpent || 0) + orderTotal) * 100) / 100,
    lastOrderAt: order.createdAt || nowIso,
    lastOrderId: order.id,
    lastOrderNumber: order.orderNumber,
    createdAt: existing?.createdAt || order.createdAt || nowIso,
    updatedAt: nowIso,
  });

  if (existingIdx >= 0) {
    localList[existingIdx] = mergedProfile;
  } else {
    localList.push(mergedProfile);
  }
  writeLocalProfiles(localList);

  // Persist atomically to Firestore /customer_profiles/{phone} using increment()
  // so non-admin checkout can merge into an existing phone profile without reading PII.
  try {
    const profileRef = doc(db, COLLECTIONS.CUSTOMER_PROFILES, phone);
    const firestorePayload = stripUndefinedDeep({
      phone,
      name: safeName,
      address: safeAddress,
      ...(safeGps
        ? {
            gpsLocation: safeGps,
            locationConsentGranted: true,
          }
        : existing?.gpsLocation
        ? {}
        : {
            locationConsentGranted: false,
          }),
      ordersCount: orderCountDelta > 0 ? increment(orderCountDelta) : 0,
      totalSpent: orderTotal > 0 ? increment(orderTotal) : 0,
      lastOrderAt: order.createdAt || nowIso,
      lastOrderId: order.id,
      lastOrderNumber: order.orderNumber,
      updatedAt: nowIso,
    });
    await setDoc(profileRef, firestorePayload, { merge: true });
  } catch (error) {
    logFirestoreWarning(error, OperationType.WRITE, `${COLLECTIONS.CUSTOMER_PROFILES}/${phone}`);
  }

  return mergedProfile;
}

export function getLocalCustomerProfiles(): CustomerProfileRecord[] {
  return readLocalProfiles();
}

export async function fetchAllCustomerProfiles(): Promise<CustomerProfileRecord[]> {
  const admin = await isCurrentUserAdmin();
  if (!admin) return [];

  try {
    const q = query(collection(db, COLLECTIONS.CUSTOMER_PROFILES), limit(100));
    const snap = await getDocs(q);
    const list: CustomerProfileRecord[] = snap.docs
      .map((d) => ({
        ...(d.data() as CustomerProfileRecord),
        phone: normalizeCustomerPhone(d.id || (d.data() as CustomerProfileRecord).phone || ''),
      }))
      .filter((p) => isValidCustomerPhoneKey(p.phone));

    if (list.length > 0) {
      const mergedLocal = mergeCustomerProfiles([...readLocalProfiles(), ...list], [], readErasedCustomerRegistry());
      writeLocalProfiles(mergedLocal);
    }
    return list;
  } catch (error) {
    logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.CUSTOMER_PROFILES);
    return readLocalProfiles();
  }
}

export function subscribeAdminCustomerProfiles(
  onUpdate: (profiles: CustomerProfileRecord[]) => void
): Unsubscribe {
  let isDisposed = false;
  let remoteUnsub: Unsubscribe | null = null;

  const emitLocal = () => {
    if (!isDisposed) {
      onUpdate(readLocalProfiles());
    }
  };
  emitLocal();

  const attachListener = async () => {
    if (remoteUnsub) {
      remoteUnsub();
      remoteUnsub = null;
    }
    const admin = await isCurrentUserAdmin();
    if (isDisposed || !admin) return;

    const q = query(collection(db, COLLECTIONS.CUSTOMER_PROFILES), limit(100));
    remoteUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (isDisposed) return;
        const remoteList: CustomerProfileRecord[] = snapshot.docs
          .map((d) => ({
            ...(d.data() as CustomerProfileRecord),
            phone: normalizeCustomerPhone(d.id || (d.data() as CustomerProfileRecord).phone || ''),
          }))
          .filter((p) => isValidCustomerPhoneKey(p.phone));

        const merged = mergeCustomerProfiles(
          [...readLocalProfiles(), ...remoteList],
          [],
          readErasedCustomerRegistry()
        );
        writeLocalProfiles(merged);
        onUpdate(merged);
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTIONS.CUSTOMER_PROFILES);
        emitLocal();
      }
    );
  };

  void attachListener();

  const authUnsub = onAuthStateChanged(auth, (user) => {
    if (isDisposed) return;
    if (user) {
      void attachListener();
    } else if (remoteUnsub) {
      remoteUnsub();
      remoteUnsub = null;
    }
  });

  const handleLocalEvent = () => emitLocal();
  if (typeof window !== 'undefined') {
    window.addEventListener(CUSTOMER_PROFILES_UPDATED_EVENT, handleLocalEvent);
  }

  return () => {
    isDisposed = true;
    authUnsub();
    if (remoteUnsub) remoteUnsub();
    if (typeof window !== 'undefined') {
      window.removeEventListener(CUSTOMER_PROFILES_UPDATED_EVENT, handleLocalEvent);
    }
  };
}

/**
 * Privacy erasure (Admin only):
 * Deletes the customer profile from Firestore & local cache, records erasure timestamp,
 * and scrubs PII (name, phone, address, GPS coordinates) from existing orders
 * while keeping order financial totals intact for store accounting.
 */
export async function eraseCustomerProfileData(
  rawPhone: string,
  allOrders: Order[]
): Promise<{ deletedProfile: boolean; anonymizedOrdersCount: number }> {
  const admin = await isCurrentUserAdmin();
  if (!admin) {
    throw new Error('مسح بيانات العملاء متاح لمشرفي المنصة (Admin) فقط');
  }

  const phone = normalizeCustomerPhone(rawPhone);
  if (!isValidCustomerPhoneKey(phone)) {
    throw new Error('رقم الموبايل غير صالح لمسح البيانات');
  }

  const nowIso = new Date().toISOString();

  // 1. Record erasure timestamp so historical caches do not resurrect this PII
  const reg = readErasedCustomerRegistry();
  reg[phone] = nowIso;
  writeErasedCustomerRegistry(reg);

  // 2. Remove from local customer profiles and guest contact storage
  const remainingLocal = readLocalProfiles().filter((p) => p.phone !== phone);
  writeLocalProfiles(remainingLocal);
  clearGuestLocalContactIfMatches(phone);

  // 3. Delete Firestore /customer_profiles/{phone}
  try {
    await deleteDoc(doc(db, COLLECTIONS.CUSTOMER_PROFILES, phone));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTIONS.CUSTOMER_PROFILES}/${phone}`);
  }

  // 4. Scrub PII from matching fallback orders in localStorage
  if (typeof window !== 'undefined') {
    try {
      const rawFallback = window.localStorage.getItem(FALLBACK_ORDERS_STORAGE_KEY);
      if (rawFallback) {
        const parsed = JSON.parse(rawFallback);
        if (Array.isArray(parsed)) {
          const updatedFallback = parsed.map((ord: Order) => {
            if (normalizeCustomerPhone(ord.customerPhone || '') !== phone) return ord;
            const copy: Order = {
              ...ord,
              customerName: 'تم مسح البيانات',
              customerPhone: 'محذوف',
              deliveryAddress: 'تم مسح العنوان بناءً على طلب العميل',
              updatedAt: nowIso,
            };
            delete copy.deliveryCoordinates;
            return copy;
          });
          window.localStorage.setItem(FALLBACK_ORDERS_STORAGE_KEY, JSON.stringify(updatedFallback));
        }
      }
    } catch {
      // ignore
    }
  }

  // 5. Scrub PII from matching Firestore orders (preserving immutable createdAt, customerId, total, items)
  const matchingOrders = allOrders.filter(
    (o) => normalizeCustomerPhone(o.customerPhone || '') === phone
  );

  let anonymizedOrdersCount = 0;
  await Promise.all(
    matchingOrders.map(async (ord) => {
      anonymizedOrdersCount += 1;
      try {
        await updateDoc(doc(db, COLLECTIONS.ORDERS, ord.id), {
          customerName: 'تم مسح البيانات',
          customerPhone: 'محذوف',
          deliveryAddress: 'تم مسح العنوان بناءً على طلب العميل',
          deliveryCoordinates: deleteField(),
          updatedAt: nowIso,
        });
      } catch (error) {
        logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTIONS.ORDERS}/${ord.id}`);
      }
    })
  );

  return {
    deletedProfile: true,
    anonymizedOrdersCount,
  };
}
