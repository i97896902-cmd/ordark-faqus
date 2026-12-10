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
import { Order, OrderStatus, PaymentStatus, OrderStatusHistoryEntry } from '../types';
import { apiRequest, generateClientIdempotencyKey } from '../lib/apiClient';
import { AR_MESSAGES } from '../i18n/ar';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';
import { upsertCustomerProfileFromOrder } from './customerProfileService';
import { computeOrderDeliveryPinHash } from '../utils/courierCodeHash';

const COLLECTION_NAME = 'orders';
export const ORDER_UPDATED_EVENT = 'orderak-order-updated';
export const FIRST_ORDER_STATUS_UPDATED_EVENT = 'orderak-first-order-status-updated';
export const FIRST_ORDER_FREE_DELIVERY_THRESHOLD = 0;
const FIRST_FREE_DELIVERY_STORAGE_KEY = 'orderak_first_free_delivery_used_v1';
const FALLBACK_ORDERS_STORAGE_KEY = 'orderak_fallback_orders_v1';
const TEST_PROBE_ORDER_IDS = new Set(['order-live-verify-1', 'test-probe-1', 'test-invalid-1']);

interface FirstOrderRegistryState {
  uids: string[];
  phones: string[];
  guestUsed: boolean;
}

function readFirstOrderRegistry(): FirstOrderRegistryState {
  if (typeof window === 'undefined') {
    return { uids: [], phones: [], guestUsed: false };
  }
  try {
    const raw = window.localStorage.getItem(FIRST_FREE_DELIVERY_STORAGE_KEY);
    if (!raw) return { uids: [], phones: [], guestUsed: false };
    const parsed = JSON.parse(raw);
    return {
      uids: Array.isArray(parsed?.uids) ? parsed.uids : [],
      phones: Array.isArray(parsed?.phones) ? parsed.phones : [],
      guestUsed: Boolean(parsed?.guestUsed),
    };
  } catch {
    return { uids: [], phones: [], guestUsed: false };
  }
}

export function hasUserUsedFirstOrderFreeDelivery(
  uid?: string | null,
  phone?: string | null,
  existingOrders?: Order[]
): boolean {
  const cleanUid = (uid || '').trim();
  const cleanPhone = phone ? normalizeEgyptianPhone(phone) : '';

  const ordersToCheck =
    existingOrders && existingOrders.length > 0
      ? existingOrders
      : Array.from(memoryFallbackOrders.values());

  const hasValidPreviousOrder = ordersToCheck.some((o) => {
    if (o.status === 'cancelled' || o.status === 'rejected') return false;
    if (cleanUid && cleanUid !== 'guest' && o.customerId === cleanUid) return true;
    if (cleanPhone && normalizeEgyptianPhone(o.customerPhone || '') === cleanPhone) {
      return true;
    }
    return false;
  });

  if (hasValidPreviousOrder) return true;

  const reg = readFirstOrderRegistry();
  if (cleanUid && cleanUid !== 'guest' && reg.uids.includes(cleanUid)) return true;
  if (cleanPhone && reg.phones.includes(cleanPhone)) return true;
  if ((!cleanUid || cleanUid === 'guest') && !cleanPhone && reg.guestUsed) return true;

  return false;
}

export function markFirstOrderFreeDeliveryUsed(
  uid?: string | null,
  phone?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const reg = readFirstOrderRegistry();
    const cleanUid = (uid || '').trim();
    const cleanPhone = phone ? normalizeEgyptianPhone(phone) : '';
    const nextUids =
      cleanUid && cleanUid !== 'guest' && !reg.uids.includes(cleanUid)
        ? [...reg.uids, cleanUid]
        : reg.uids;
    const nextPhones =
      cleanPhone && !reg.phones.includes(cleanPhone)
        ? [...reg.phones, cleanPhone]
        : reg.phones;

    window.localStorage.setItem(
      FIRST_FREE_DELIVERY_STORAGE_KEY,
      JSON.stringify({
        uids: nextUids,
        phones: nextPhones,
        guestUsed: true,
      })
    );
    window.dispatchEvent(new CustomEvent(FIRST_ORDER_STATUS_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

// Store the customer's generated PIN strictly in memory (never in localStorage or sessionStorage - 7.6.2)
const memoryCustomerPins = new Map<string, string>();
const memoryFallbackOrders = new Map<string, Order>();

function loadPersistedFallbackOrders(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(FALLBACK_ORDERS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          !TEST_PROBE_ORDER_IDS.has(item.id)
        ) {
          const clean = { ...(item as Order) };
          delete clean.deliveryPin;
          memoryFallbackOrders.set(clean.id, clean);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

loadPersistedFallbackOrders();

export function saveMemoryFallbackOrder(order: Order): void {
  if (!order?.id || TEST_PROBE_ORDER_IDS.has(order.id)) return;
  const cleanOrder: Order = { ...order };
  delete cleanOrder.deliveryPin;
  memoryFallbackOrders.set(cleanOrder.id, cleanOrder);
  if (typeof window !== 'undefined') {
    try {
      const list = Array.from(memoryFallbackOrders.values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 50);
      window.localStorage.setItem(FALLBACK_ORDERS_STORAGE_KEY, JSON.stringify(list));
      window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: cleanOrder }));
    } catch {
      // ignore storage errors
    }
  }
}

function mergeWithFallbackOrders(
  firestoreOrders: Order[],
  filterFn?: (order: Order) => boolean
): Order[] {
  loadPersistedFallbackOrders();
  const byId = new Map<string, Order>();
  for (const ord of memoryFallbackOrders.values()) {
    if (!TEST_PROBE_ORDER_IDS.has(ord.id) && (!filterFn || filterFn(ord))) {
      byId.set(ord.id, ord);
    }
  }
  for (const ord of firestoreOrders) {
    if (!TEST_PROBE_ORDER_IDS.has(ord.id) && (!filterFn || filterFn(ord))) {
      byId.set(ord.id, ord);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function normalizeEgyptianPhone(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let converted = '';
  for (const ch of String(input || '')) {
    const arIdx = arabicDigits.indexOf(ch);
    const faIdx = persianDigits.indexOf(ch);
    if (arIdx !== -1) {
      converted += String(arIdx);
    } else if (faIdx !== -1) {
      converted += String(faIdx);
    } else {
      converted += ch;
    }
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

export function saveCustomerOrderPin(orderId: string, pin: string): void {
  if (!orderId || !/^\d{4}$/.test(pin.trim())) return;
  memoryCustomerPins.set(orderId, pin.trim());
}

export function getOrderDeliveryPin(order: Partial<Order>): string {
  if (order.deliveryPin && /^\d{4}$/.test(order.deliveryPin.trim())) {
    return order.deliveryPin.trim();
  }
  if (order.id) {
    const saved = memoryCustomerPins.get(order.id);
    if (saved && /^\d{4}$/.test(saved)) return saved;
  }
  return '••••';
}

export async function fetchCustomerOrderPin(orderId: string): Promise<string | null> {
  if (!orderId) return null;
  const cached = memoryCustomerPins.get(orderId);
  if (cached) return cached;

  try {
    const data = await apiRequest<{ deliveryPin?: string | null }>(
      `/api/order-pin?orderId=${encodeURIComponent(orderId)}`,
      { method: 'GET' }
    );
    if (data.deliveryPin && /^\d{4}$/.test(data.deliveryPin)) {
      memoryCustomerPins.set(orderId, data.deliveryPin);
      return data.deliveryPin;
    }
  } catch {
    // Customer does not own order or network unavailable
  }
  return null;
}

export function isOrderPrepaid(order: Partial<Order>): boolean {
  return order.paymentStatus === 'paid';
}

function mergeOrderStatusHistory(
  rawHistory: OrderStatusHistoryEntry[] | undefined,
  baseHistory: OrderStatusHistoryEntry[] | undefined,
  currentStatus: OrderStatus,
  createdAt: string,
  updatedAt: string,
  statusNotes?: string
): OrderStatusHistoryEntry[] {
  const combined = [...(baseHistory || []), ...(rawHistory || [])].filter(
    (entry) => entry && entry.status && entry.timestamp
  );

  const deduped: OrderStatusHistoryEntry[] = [];
  const sorted = combined.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  for (const item of sorted) {
    const last = deduped[deduped.length - 1];
    if (
      last &&
      last.status === item.status &&
      Math.abs(new Date(item.timestamp).getTime() - new Date(last.timestamp).getTime()) < 2000
    ) {
      deduped[deduped.length - 1] = { ...last, ...item };
    } else if (last && last.status === item.status) {
      deduped[deduped.length - 1] = {
        ...last,
        note: item.note || last.note,
        actor: item.actor || last.actor,
      };
    } else {
      deduped.push(item);
    }
  }

  if (!deduped.some((e) => e.status === 'new')) {
    deduped.unshift({
      status: 'new',
      timestamp: createdAt,
      note: 'تم تسجيل الطلب وبانتظار المعالجة',
      actor: 'customer',
    });
  }

  const latestEntry = deduped[deduped.length - 1];
  if (!latestEntry || latestEntry.status !== currentStatus) {
    deduped.push({
      status: currentStatus,
      previousStatus: latestEntry?.status,
      timestamp: updatedAt || new Date().toISOString(),
      note: statusNotes,
      actor:
        currentStatus === 'preparing'
          ? 'store'
          : currentStatus === 'out_for_delivery' || currentStatus === 'delivered'
          ? 'courier'
          : 'admin',
    });
  }

  return deduped;
}

export function normalizeOrder(raw: Partial<Order>, fallback?: Partial<Order>): Order {
  const base = fallback || {};
  const merged: Partial<Order> = { ...base, ...raw };

  const safeItems =
    Array.isArray(merged.items) && merged.items.length > 0
      ? merged.items
      : Array.isArray(base.items)
      ? base.items
      : [];

  const nowIso = new Date().toISOString();
  const createdAt = merged.createdAt || base.createdAt || nowIso;
  const updatedAt = merged.updatedAt || createdAt;
  const resolvedStatus = merged.status || base.status || 'new';

  const mergedHistory = mergeOrderStatusHistory(
    raw.statusHistory,
    base.statusHistory,
    resolvedStatus,
    createdAt,
    updatedAt,
    merged.statusNotes || merged.rejectionReason
  );

  const resolvedId = merged.id || base.id || `order-${Date.now()}`;
  const resolvedOrderNumber = merged.orderNumber || base.orderNumber || 'ORDK-2026-1001';

  return stripUndefinedDeep({
    ...merged,
    statusHistory: mergedHistory,
    id: resolvedId,
    orderNumber: resolvedOrderNumber,
    customerId: merged.customerId || base.customerId || '',
    customerName: merged.customerName || base.customerName || 'عميل أوردرك',
    customerPhone: merged.customerPhone || base.customerPhone || '',
    deliveryAddress: merged.deliveryAddress || base.deliveryAddress || 'فاقوس',
    storeId: merged.storeId || base.storeId || 'store-doner-ali',
    storeName: merged.storeName || base.storeName || 'متجر أوردرك فاقوس',
    items: safeItems,
    subtotal: typeof merged.subtotal === 'number' ? merged.subtotal : Number(base.subtotal) || 0,
    deliveryFee:
      typeof merged.deliveryFee === 'number' ? merged.deliveryFee : Number(base.deliveryFee) || 15,
    discount: typeof merged.discount === 'number' ? merged.discount : Number(base.discount) || 0,
    total: typeof merged.total === 'number' ? merged.total : Number(base.total) || 0,
    paymentMethod: merged.paymentMethod || base.paymentMethod || 'cash_on_delivery',
    paymentStatus: merged.paymentStatus || base.paymentStatus || 'unpaid',
    status: resolvedStatus,
    createdAt,
    updatedAt,
  } as Order);
}

export function playNewOrderAlertSound() {
  try {
    const ctx = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // Audio blocked by browser autoplay policy
  }
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const random = Math.floor(1000 + Math.random() * 9000);
  return `ORDK-${year}-${random}`;
}

export async function createOrder(
  orderInput: Omit<Order, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    orderNumber?: string;
    couponCode?: string;
    idempotencyKey?: string;
  }
): Promise<Order> {
  const cleanPhone = normalizeEgyptianPhone(orderInput.customerPhone || '');
  const validPhone = /^01[0125][0-9]{8}$/.test(cleanPhone) ? cleanPhone : '01000000000';
  const resolvedCustomerId = auth.currentUser?.uid
    ? auth.currentUser.uid
    : orderInput.customerId && /^guest-01[0125][0-9]{8}$/.test(orderInput.customerId)
    ? orderInput.customerId
    : `guest-${validPhone}`;

  const rawAddressText =
    typeof orderInput.deliveryAddress === 'string'
      ? orderInput.deliveryAddress.trim() || 'فاقوس'
      : [
          orderInput.deliveryAddress?.city,
          orderInput.deliveryAddress?.district,
          orderInput.deliveryAddress?.street,
          orderInput.deliveryAddress?.building,
          orderInput.deliveryAddress?.details,
        ]
          .filter(Boolean)
          .join(' - ') || 'فاقوس';

  const formattedAddress =
    rawAddressText.length >= 5
      ? rawAddressText.slice(0, 400)
      : `فاقوس - ${rawAddressText}`.slice(0, 400);

  const safeCustomerName =
    (orderInput.customerName || '').trim().length >= 2
      ? (orderInput.customerName || '').trim().slice(0, 120)
      : 'عميل أوردرك';

  const idempotencyKey =
    orderInput.idempotencyKey || generateClientIdempotencyKey('order');

  let serverOrder: Partial<Order> | undefined;
  let persistedOnServer = false;

  const isMultiStore = (orderInput.storeId || '').includes(',');
  const isCustomErrand = Boolean(orderInput.isCustomErrand);

  if (auth.currentUser && !isMultiStore && !isCustomErrand) {
    try {
      const data = await apiRequest<{ order?: Order; persistedOnServer?: boolean }>(
        '/api/create-order',
        {
          method: 'POST',
          idempotencyKey,
          timeoutMs: 5000,
          body: {
            storeId: orderInput.storeId || 'store-doner-ali',
            items: orderInput.items.map((it) => ({
              productId: it.productId || it.product?.id || 'doner-ali-1',
              quantity: Math.max(1, Number(it.quantity) || 1),
            })),
            ...(orderInput.couponCode ? { couponCode: orderInput.couponCode } : {}),
            deliveryAddress: formattedAddress,
            ...(orderInput.deliveryCoordinates?.consentGranted === true
              ? { deliveryCoordinates: orderInput.deliveryCoordinates }
              : {}),
            customerName: safeCustomerName,
            customerPhone: validPhone,
            paymentMethod: 'cash_on_delivery',
            ...(orderInput.notes ? { notes: orderInput.notes } : {}),
          },
        }
      );

      if (data?.order && data.persistedOnServer === true) {
        serverOrder = data.order;
        persistedOnServer = true;
      }
    } catch {
      // Fall back to validated client-side Firestore order creation
    }
  }

  const nowIso = new Date().toISOString();
  const generatedPin = String(1000 + Math.floor(Math.random() * 9000));

  const compactItems = (orderInput.items || []).map((it) => ({
    productId: it.productId || it.product?.id || 'custom-item-1',
    productName: it.productName || it.product?.name || 'منتج أوردرك',
    quantity: Math.max(1, Number(it.quantity) || 1),
    unitPrice: Math.max(0, Number(it.unitPrice) || 0),
    totalPrice: Math.max(0, Number(it.totalPrice) || 0),
    ...(it.storeId ? { storeId: it.storeId } : {}),
    ...(it.storeName ? { storeName: it.storeName } : {}),
    ...(it.selectedOptions && it.selectedOptions.length > 0
      ? { selectedOptions: it.selectedOptions }
      : {}),
    ...(it.selectedOptionsSummary ? { selectedOptionsSummary: it.selectedOptionsSummary } : {}),
    ...(it.customerNotes ? { customerNotes: it.customerNotes } : {}),
  }));

  const rawOrder: Partial<Order> =
    persistedOnServer && serverOrder
      ? serverOrder
      : {
          ...orderInput,
          id:
            orderInput.id ||
            `order-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          orderNumber: orderInput.orderNumber || generateOrderNumber(),
          customerId: resolvedCustomerId,
          customerName: safeCustomerName,
          customerPhone: validPhone,
          deliveryAddress: formattedAddress,
          storeId: (orderInput.storeId || 'store-doner-ali').slice(0, 120),
          storeName: (orderInput.storeName || 'متجر أوردرك فاقوس').slice(0, 150),
          items: compactItems,
          paymentMethod: 'cash_on_delivery',
          paymentStatus: 'unpaid',
          status: 'new',
          deliveryPin: generatedPin,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

  const normalized = normalizeOrder(rawOrder, {
    ...orderInput,
    customerId: resolvedCustomerId,
    customerName: safeCustomerName,
    customerPhone: validPhone,
    deliveryAddress: formattedAddress,
    items: compactItems,
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'unpaid',
  });

  const pinToSave =
    (rawOrder.deliveryPin && /^\d{4}$/.test(rawOrder.deliveryPin.trim())
      ? rawOrder.deliveryPin.trim()
      : null) || generatedPin;
  const deliveryPinHash = computeOrderDeliveryPinHash(normalized.id, pinToSave);
  normalized.deliveryPinHash = deliveryPinHash;

  saveCustomerOrderPin(normalized.id, pinToSave);
  saveMemoryFallbackOrder(normalized);

  if (!persistedOnServer) {
    const firestorePayload: Record<string, unknown> = {
      ...normalized,
      id: normalized.id,
      orderNumber: normalized.orderNumber,
      customerId: resolvedCustomerId,
      customerName: safeCustomerName,
      customerPhone: validPhone,
      deliveryAddress: formattedAddress,
      storeId: (normalized.storeId || 'store-doner-ali').slice(0, 120),
      storeName: (normalized.storeName || 'متجر أوردرك فاقوس').slice(0, 150),
      status: 'new',
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      deliveryPinHash,
      subtotal: Math.max(0, Number(normalized.subtotal) || 0),
      deliveryFee: Math.max(0, Number(normalized.deliveryFee) || 0),
      discount: Math.max(0, Number(normalized.discount) || 0),
      total: Math.max(0, Number(normalized.total) || 0),
      items: compactItems.length > 0 ? compactItems : normalized.items,
      createdAt: normalized.createdAt || nowIso,
      updatedAt: normalized.updatedAt || nowIso,
    };
    delete firestorePayload.deliveryPin;

    const cleanFirestoreDoc = stripUndefinedDeep(firestorePayload);
    const writeToFirestore = async () => {
      try {
        await setDoc(doc(db, COLLECTION_NAME, normalized.id), cleanFirestoreDoc);
      } catch (firstErr) {
        await new Promise((r) => setTimeout(r, 400));
        try {
          await setDoc(doc(db, COLLECTION_NAME, normalized.id), cleanFirestoreDoc);
        } catch (secondErr) {
          logFirestoreWarning(
            secondErr || firstErr,
            OperationType.CREATE,
            `${COLLECTION_NAME}/${normalized.id}`
          );
        }
      }
    };

    await Promise.race([
      writeToFirestore(),
      new Promise<void>((resolve) => setTimeout(resolve, 6500)),
    ]);
  }

  const resultOrder: Order = {
    ...normalized,
    deliveryPin: pinToSave,
  };

  markFirstOrderFreeDeliveryUsed(resolvedCustomerId, validPhone);
  saveGuestContact({ name: safeCustomerName, phone: validPhone });
  void upsertCustomerProfileFromOrder(resultOrder);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: resultOrder }));
  }

  return resultOrder;
}

export const DEFAULT_STATUS_NOTES: Partial<Record<OrderStatus, string>> =
  AR_MESSAGES.orders.statusNotes;

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  rejectionReason?: string,
  statusNotes?: string,
  fallbackBaseOrder?: Order,
  isAdminAction = false
): Promise<Order | null> {
  if (status === 'delivered' && !isAdminAction) {
    throw new Error(AR_MESSAGES.orders.directDeliveredForbidden);
  }

  const now = new Date().toISOString();
  const resolvedNotes = statusNotes !== undefined ? statusNotes : DEFAULT_STATUS_NOTES[status];

  const actor: OrderStatusHistoryEntry['actor'] =
    status === 'cancelled' && rejectionReason?.includes('العميل')
      ? 'customer'
      : status === 'preparing'
      ? 'store'
      : status === 'out_for_delivery'
      ? 'courier'
      : 'admin';

  try {
    const orderRef = doc(db, COLLECTION_NAME, orderId);
    const snap = await getDoc(orderRef).catch(() => null);
    const currentData =
      snap && snap.exists()
        ? (snap.data() as Order)
        : memoryFallbackOrders.get(orderId) || fallbackBaseOrder;

    const prevHistory = currentData?.statusHistory || [];
    const newEntry: OrderStatusHistoryEntry = stripUndefinedDeep({
      status,
      previousStatus: currentData?.status !== status ? currentData?.status : undefined,
      timestamp: now,
      note: rejectionReason || resolvedNotes,
      actor,
    });

    const isCustomerCancel = actor === 'customer' && status === 'cancelled';

    const updatePayload = stripUndefinedDeep(
      isCustomerCancel
        ? {
            status,
            updatedAt: now,
            statusHistory: [...prevHistory, newEntry],
          }
        : {
            status,
            updatedAt: now,
            statusHistory: [...prevHistory, newEntry],
            ...(status === 'delivered'
              ? {
                  paymentStatus: 'paid' as PaymentStatus,
                  deliveryPinVerified: true,
                  deliveryPinVerifiedAt: now,
                }
              : {}),
            ...(rejectionReason !== undefined ? { rejectionReason } : {}),
            ...(resolvedNotes !== undefined ? { statusNotes: resolvedNotes } : {}),
          }
    );

    const merged = normalizeOrder({ ...(currentData || {}), ...updatePayload, id: orderId });
    saveMemoryFallbackOrder(merged);

    await updateDoc(orderRef, updatePayload).catch(async (error) => {
      await setDoc(orderRef, updatePayload, { merge: true }).catch(() => {
        logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${orderId}`);
      });
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: merged }));
    }
    return merged;
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${orderId}`);
    return null;
  }
}

export async function verifyOrderDeliveryPin(
  orderId: string,
  pin: string,
  orderContext?: Partial<Order> | null
): Promise<{ valid: boolean; error?: string }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { valid: false, error: AR_MESSAGES.orders.pinFormatError };
  }

  const matchesLocalPin = (): boolean => {
    const localPin = memoryCustomerPins.get(orderId);
    if (localPin && localPin === cleanPin) return true;
    if (orderContext?.deliveryPin && orderContext.deliveryPin.trim() === cleanPin) {
      return true;
    }
    const targetHash =
      orderContext?.deliveryPinHash || memoryFallbackOrders.get(orderId)?.deliveryPinHash;
    if (targetHash && targetHash === computeOrderDeliveryPinHash(orderId, cleanPin)) {
      return true;
    }
    return false;
  };

  if (auth.currentUser) {
    try {
      await apiRequest('/api/verify-delivery-pin', {
        method: 'POST',
        body: { orderId, pin: cleanPin },
      });
      return { valid: true };
    } catch (err) {
      if (matchesLocalPin()) {
        return { valid: true };
      }
      const msg = err instanceof Error ? err.message : AR_MESSAGES.orders.pinInvalidError;
      return { valid: false, error: msg };
    }
  }

  if (matchesLocalPin()) {
    return { valid: true };
  }

  const targetHash =
    orderContext?.deliveryPinHash || memoryFallbackOrders.get(orderId)?.deliveryPinHash;
  if (targetHash || memoryCustomerPins.has(orderId) || orderContext?.deliveryPin) {
    return { valid: false, error: AR_MESSAGES.orders.pinInvalidError };
  }

  return { valid: false, error: AR_MESSAGES.orders.pinInvalidError };
}

export async function getOrderById(orderId: string, fallback?: Order): Promise<Order | null> {
  try {
    const snap = await getDoc(doc(db, COLLECTION_NAME, orderId));
    if (snap.exists()) {
      const normalized = normalizeOrder(
        { id: snap.id, ...(snap.data() as Partial<Order>) },
        fallback
      );
      saveMemoryFallbackOrder(normalized);
      return normalized;
    }
  } catch {
    // ignore
  }
  const mem = memoryFallbackOrders.get(orderId);
  if (mem) return normalizeOrder(mem, fallback);
  return fallback ? normalizeOrder(fallback) : null;
}

export function subscribeSingleOrder(
  orderId: string,
  initialOrder: Order,
  onOrderChange: (order: Order) => void
): Unsubscribe {
  const orderRef = doc(db, COLLECTION_NAME, orderId);
  return onSnapshot(
    orderRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<Order>;
        const normalized = normalizeOrder({ ...data, id: docSnap.id }, initialOrder);
        saveMemoryFallbackOrder(normalized);
        onOrderChange(normalized);
      } else {
        const mem = memoryFallbackOrders.get(orderId);
        if (mem) {
          onOrderChange(normalizeOrder(mem, initialOrder));
        }
      }
    },
    (error) => {
      logFirestoreWarning(error, OperationType.GET, `${COLLECTION_NAME}/${orderId}`);
      const mem = memoryFallbackOrders.get(orderId);
      if (mem) {
        onOrderChange(normalizeOrder(mem, initialOrder));
      }
    }
  );
}

export function linkGuestOrdersToAccount(
  userId: string,
  phoneNumber?: string
): number {
  if (!userId || userId === 'guest') return 0;
  loadPersistedFallbackOrders();
  const cleanPhone = normalizeEgyptianPhone(phoneNumber || getSavedGuestContact().phone || '');
  let linkedCount = 0;

  for (const [id, ord] of memoryFallbackOrders.entries()) {
    const ordPhone = normalizeEgyptianPhone(ord.customerPhone || '');
    const isSamePhone = Boolean(cleanPhone && ordPhone === cleanPhone);
    const isGuestOnDevice = ord.customerId.startsWith('guest-');
    if (ord.customerId !== userId && (isSamePhone || (!cleanPhone && isGuestOnDevice))) {
      const updatedOrder: Order = { ...ord, customerId: userId };
      memoryFallbackOrders.set(id, updatedOrder);
      linkedCount += 1;
    }
  }

  if (linkedCount > 0) {
    if (typeof window !== 'undefined') {
      try {
        const list = Array.from(memoryFallbackOrders.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 50);
        window.localStorage.setItem(FALLBACK_ORDERS_STORAGE_KEY, JSON.stringify(list));
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT));
    }
  }
  return linkedCount;
}

export function subscribeCustomerOrders(
  userId: string,
  onUpdate: (orders: Order[]) => void,
  customerPhone?: string
): Unsubscribe {
  const savedGuestPhone = getSavedGuestContact().phone;
  const cleanPhone = normalizeEgyptianPhone(customerPhone || savedGuestPhone || '');

  const matchesCustomer = (o: Order): boolean => {
    const ordPhone = normalizeEgyptianPhone(o.customerPhone || '');
    const phoneMatch = Boolean(cleanPhone && ordPhone === cleanPhone);
    if (!userId || userId === 'guest') {
      return phoneMatch || o.customerId.startsWith('guest');
    }
    return o.customerId === userId || phoneMatch;
  };

  if (!userId || userId === 'guest') {
    const emitGuest = () => {
      onUpdate(mergeWithFallbackOrders([], matchesCustomer));
    };
    emitGuest();

    if (typeof window === 'undefined') return () => {};
    const handleEvent = () => emitGuest();
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) emitGuest();
    };
    window.addEventListener(ORDER_UPDATED_EVENT, handleEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ORDER_UPDATED_EVENT, handleEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }

  // Emit any in-memory/phone-matched orders immediately
  const initialMerged = mergeWithFallbackOrders([], matchesCustomer);
  if (initialMerged.length > 0) {
    onUpdate(initialMerged);
  }

  let latestRemote: Order[] = [];

  // Avoid composite index error by filtering by customerId and sorting by createdAt in memory
  const q = query(
    collection(db, COLLECTION_NAME),
    where('customerId', '==', userId),
    limit(100)
  );

  const unsubSnapshot = onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => {
        const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
        saveMemoryFallbackOrder(norm);
        return norm;
      });
      latestRemote = list;
      onUpdate(mergeWithFallbackOrders(list, matchesCustomer));
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
      onUpdate(mergeWithFallbackOrders([], matchesCustomer));
    }
  );

  if (typeof window === 'undefined') {
    return unsubSnapshot;
  }

  const handleLocalEvent = () => {
    onUpdate(mergeWithFallbackOrders(latestRemote, matchesCustomer));
  };
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) {
      onUpdate(mergeWithFallbackOrders(latestRemote, matchesCustomer));
    }
  };
  window.addEventListener(ORDER_UPDATED_EVENT, handleLocalEvent);
  window.addEventListener('storage', handleStorage);

  return () => {
    unsubSnapshot();
    window.removeEventListener(ORDER_UPDATED_EVENT, handleLocalEvent);
    window.removeEventListener('storage', handleStorage);
  };
}

export function subscribeCourierOrders(
  courierId: string,
  canViewAll: boolean,
  onUpdate: (orders: Order[]) => void
): Unsubscribe {
  if (canViewAll) {
    return subscribeAllOrders((allOrders) => {
      onUpdate(allOrders);
    });
  }

  if (!courierId) {
    onUpdate([]);
    return () => {};
  }

  const isRelevantForCourier = (o: Order): boolean => {
    if (o.courierId === courierId) return true;
    const isUnassignedReady =
      (!o.courierId || o.courierId === '') &&
      (o.status === 'accepted' || o.status === 'preparing');
    return isUnassignedReady;
  };

  let latestAssignedRemote: Order[] = [];
  let latestAvailableRemote: Order[] = [];

  const emitCombined = () => {
    const combinedRemote = [...latestAssignedRemote, ...latestAvailableRemote];
    onUpdate(mergeWithFallbackOrders(combinedRemote, isRelevantForCourier));
  };

  emitCombined();

  let assignedUnsub: Unsubscribe | null = null;
  let availableUnsub: Unsubscribe | null = null;
  let isDisposed = false;

  const attachRemote = () => {
    if (assignedUnsub) {
      assignedUnsub();
      assignedUnsub = null;
    }
    if (availableUnsub) {
      availableUnsub();
      availableUnsub = null;
    }
    if (isDisposed || !auth.currentUser) return;

    const assignedQuery = query(
      collection(db, COLLECTION_NAME),
      where('courierId', '==', courierId),
      limit(100)
    );
    assignedUnsub = onSnapshot(
      assignedQuery,
      (snapshot) => {
        latestAssignedRemote = snapshot.docs.map((d) => {
          const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
          saveMemoryFallbackOrder(norm);
          return norm;
        });
        emitCombined();
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
        emitCombined();
      }
    );

    const availableQuery = query(
      collection(db, COLLECTION_NAME),
      where('status', 'in', ['accepted', 'preparing']),
      limit(50)
    );
    availableUnsub = onSnapshot(
      availableQuery,
      (snapshot) => {
        latestAvailableRemote = snapshot.docs
          .map((d) => normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) }))
          .filter((o) => !o.courierId || o.courierId === '');
        emitCombined();
      },
      () => {
        emitCombined();
      }
    );
  };

  attachRemote();

  const authUnsub = onAuthStateChanged(auth, (user) => {
    if (isDisposed) return;
    if (user) {
      attachRemote();
    } else {
      latestAssignedRemote = [];
      latestAvailableRemote = [];
      emitCombined();
    }
  });

  const handleLocalEvent = () => emitCombined();
  const handleStorageEvent = (e: StorageEvent) => {
    if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) {
      emitCombined();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(ORDER_UPDATED_EVENT, handleLocalEvent);
    window.addEventListener('storage', handleStorageEvent);
  }

  return () => {
    isDisposed = true;
    authUnsub();
    if (assignedUnsub) assignedUnsub();
    if (availableUnsub) availableUnsub();
    if (typeof window !== 'undefined') {
      window.removeEventListener(ORDER_UPDATED_EVENT, handleLocalEvent);
      window.removeEventListener('storage', handleStorageEvent);
    }
  };
}

export async function refreshAllOrdersNow(): Promise<Order[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME), limit(100));
    const snap = await getDocs(q);
    const list: Order[] = [];
    snap.docs.forEach((d) => {
      if (TEST_PROBE_ORDER_IDS.has(d.id)) {
        deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
        return;
      }
      const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
      saveMemoryFallbackOrder(norm);
      list.push(norm);
    });
    return mergeWithFallbackOrders(list);
  } catch (error) {
    logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
    return mergeWithFallbackOrders([]);
  }
}

export function subscribeAllOrders(
  onUpdate: (orders: Order[], hasNewOrder: boolean) => void
): Unsubscribe {
  let isFirstLoad = true;
  let previousCount = 0;
  let latestRemoteList: Order[] = [];
  let activeSnapshotUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let isDisposed = false;

  const emitMerged = (remoteList: Order[]) => {
    if (isDisposed) return;
    latestRemoteList = remoteList;
    const merged = mergeWithFallbackOrders(remoteList);
    const hasNew = !isFirstLoad && merged.length > previousCount;
    previousCount = merged.length;
    isFirstLoad = false;
    onUpdate(merged, hasNew);
  };

  // Emit any local/fallback orders immediately so Admin UI is never blank while connecting
  const initialLocal = mergeWithFallbackOrders([]);
  if (initialLocal.length > 0) {
    previousCount = initialLocal.length;
    onUpdate(initialLocal, false);
  }

  const startSnapshotListener = () => {
    if (isDisposed) return;
    if (activeSnapshotUnsub) {
      activeSnapshotUnsub();
      activeSnapshotUnsub = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }

    const q = query(collection(db, COLLECTION_NAME), limit(100));

    activeSnapshotUnsub = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = [];
        snapshot.docs.forEach((d) => {
          if (TEST_PROBE_ORDER_IDS.has(d.id)) {
            deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
            return;
          }
          const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
          saveMemoryFallbackOrder(norm);
          list.push(norm);
        });
        emitMerged(list);
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
        emitMerged(latestRemoteList);
        // Automatically retry connecting if initial snapshot failed before auth token was ready
        if (!isDisposed) {
          retryTimer = setTimeout(() => {
            startSnapshotListener();
          }, 2500);
        }
      }
    );
  };

  startSnapshotListener();

  // Re-attach listener whenever Firebase Auth state / token changes
  const authUnsub = onAuthStateChanged(auth, (user) => {
    if (isDisposed) return;
    if (user) {
      user
        .getIdToken()
        .then(() => {
          if (!isDisposed) startSnapshotListener();
        })
        .catch(() => {});
    }
  });

  const handleLocalOrderEvent = () => {
    emitMerged(latestRemoteList);
  };

  const handleStorageEvent = (e: StorageEvent) => {
    if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) {
      emitMerged(latestRemoteList);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(ORDER_UPDATED_EVENT, handleLocalOrderEvent);
    window.addEventListener('storage', handleStorageEvent);
  }

  return () => {
    isDisposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (activeSnapshotUnsub) activeSnapshotUnsub();
    authUnsub();
    if (typeof window !== 'undefined') {
      window.removeEventListener(ORDER_UPDATED_EVENT, handleLocalOrderEvent);
      window.removeEventListener('storage', handleStorageEvent);
    }
  };
}

