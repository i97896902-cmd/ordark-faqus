import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Order, OrderStatus, OrderStatusHistoryEntry } from '../types';
import { apiRequest, generateClientIdempotencyKey } from '../lib/apiClient';
import { AR_MESSAGES } from '../i18n/ar';

const COLLECTION_NAME = 'orders';
export const ORDER_UPDATED_EVENT = 'orderak-order-updated';
const FALLBACK_ORDERS_STORAGE_KEY = 'orderak_fallback_orders_v1';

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
        if (item && typeof item === 'object' && typeof item.id === 'string') {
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

function saveMemoryFallbackOrder(order: Order): void {
  const cleanOrder: Order = { ...order };
  delete cleanOrder.deliveryPin;
  memoryFallbackOrders.set(cleanOrder.id, cleanOrder);
  if (typeof window !== 'undefined') {
    try {
      const list = Array.from(memoryFallbackOrders.values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 50);
      window.localStorage.setItem(FALLBACK_ORDERS_STORAGE_KEY, JSON.stringify(list));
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
    if (!filterFn || filterFn(ord)) {
      byId.set(ord.id, ord);
    }
  }
  for (const ord of firestoreOrders) {
    if (!filterFn || filterFn(ord)) {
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
  const resolvedCustomerId =
    auth.currentUser?.uid || orderInput.customerId || `guest-${cleanPhone || Date.now()}`;

  const formattedAddress =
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

  const idempotencyKey =
    orderInput.idempotencyKey || generateClientIdempotencyKey('order');

  let serverOrder: Partial<Order> | undefined;
  let persistedOnServer = false;

  if (auth.currentUser) {
    try {
      const data = await apiRequest<{ order?: Order; persistedOnServer?: boolean }>(
        '/api/create-order',
        {
          method: 'POST',
          idempotencyKey,
          timeoutMs: 8000,
          body: {
            storeId: orderInput.storeId || 'store-doner-ali',
            items: orderInput.items.map((it) => ({
              productId: it.productId || it.product?.id || 'doner-ali-1',
              quantity: Math.max(1, Number(it.quantity) || 1),
            })),
            ...(orderInput.couponCode ? { couponCode: orderInput.couponCode } : {}),
            deliveryAddress:
              formattedAddress.length >= 5 ? formattedAddress : `فاقوس - ${formattedAddress}`,
            customerName:
              (orderInput.customerName || '').trim().length >= 2
                ? orderInput.customerName.trim()
                : 'عميل أوردرك',
            customerPhone: cleanPhone || orderInput.customerPhone.trim(),
            paymentMethod: 'cash_on_delivery',
            ...(orderInput.notes ? { notes: orderInput.notes } : {}),
          },
        }
      );

      if (data?.order) {
        serverOrder = data.order;
        persistedOnServer = data.persistedOnServer === true;
      }
    } catch {
      // Fall back to verified client-side cash order creation whenever /api/create-order
      // fails (e.g. unseeded Firestore catalog, multi-store cart, or missing server credentials).
    }
  }

  const nowIso = new Date().toISOString();
  const generatedPin = String(1000 + Math.floor(Math.random() * 9000));

  const rawOrder: Partial<Order> = serverOrder || {
    ...orderInput,
    id: orderInput.id || `order-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    orderNumber: orderInput.orderNumber || generateOrderNumber(),
    customerId: resolvedCustomerId,
    customerName: (orderInput.customerName || '').trim() || 'عميل أوردرك',
    customerPhone: cleanPhone || (orderInput.customerPhone || '').trim(),
    deliveryAddress: formattedAddress,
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
    customerPhone: cleanPhone || (orderInput.customerPhone || '').trim(),
    deliveryAddress: formattedAddress,
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'unpaid',
  });

  const pinToSave =
    (rawOrder.deliveryPin && /^\d{4}$/.test(rawOrder.deliveryPin.trim())
      ? rawOrder.deliveryPin.trim()
      : null) || generatedPin;

  saveCustomerOrderPin(normalized.id, pinToSave);
  saveMemoryFallbackOrder(normalized);

  if (!persistedOnServer) {
    const firestorePayload: Partial<Order> = { ...normalized };
    delete firestorePayload.deliveryPin;

    await Promise.race([
      setDoc(
        doc(db, COLLECTION_NAME, normalized.id),
        stripUndefinedDeep(firestorePayload)
      ).catch((error) => {
        logFirestoreWarning(error, OperationType.CREATE, `${COLLECTION_NAME}/${normalized.id}`);
      }),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  }

  const resultOrder: Order = {
    ...normalized,
    deliveryPin: pinToSave,
  };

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
  fallbackBaseOrder?: Order
): Promise<Order | null> {
  if (status === 'delivered') {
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
            ...(rejectionReason !== undefined ? { rejectionReason } : {}),
            ...(resolvedNotes !== undefined ? { statusNotes: resolvedNotes } : {}),
          }
    );

    const merged = normalizeOrder({ ...(currentData || {}), ...updatePayload, id: orderId });
    saveMemoryFallbackOrder(merged);

    await updateDoc(orderRef, updatePayload).catch((error) => {
      logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${orderId}`);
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
  pin: string
): Promise<{ valid: boolean; error?: string }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { valid: false, error: AR_MESSAGES.orders.pinFormatError };
  }

  if (!auth.currentUser) {
    return { valid: false, error: AR_MESSAGES.auth.loginRequiredShort };
  }

  try {
    await apiRequest('/api/verify-delivery-pin', {
      method: 'POST',
      body: { orderId, pin: cleanPin },
    });
    return { valid: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : AR_MESSAGES.orders.pinInvalidError;
    return { valid: false, error: msg };
  }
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

export function subscribeCustomerOrders(
  userId: string,
  onUpdate: (orders: Order[]) => void,
  _customerPhone?: string
): Unsubscribe {
  if (!userId || userId === 'guest') {
    onUpdate(mergeWithFallbackOrders([], (o) => o.customerId.startsWith('guest')));
    return () => {};
  }

  // Emit any in-memory orders immediately
  const initialMerged = mergeWithFallbackOrders([], (o) => o.customerId === userId);
  if (initialMerged.length > 0) {
    onUpdate(initialMerged);
  }

  // Avoid composite index error by filtering by customerId and sorting by createdAt in memory
  const q = query(
    collection(db, COLLECTION_NAME),
    where('customerId', '==', userId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => {
        const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
        saveMemoryFallbackOrder(norm);
        return norm;
      });
      onUpdate(mergeWithFallbackOrders(list, (o) => o.customerId === userId));
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
      onUpdate(mergeWithFallbackOrders([], (o) => o.customerId === userId));
    }
  );
}

export function subscribeAllOrders(
  onUpdate: (orders: Order[], hasNewOrder: boolean) => void
): Unsubscribe {
  let isFirstLoad = true;
  let previousCount = 0;

  const q = query(
    collection(db, COLLECTION_NAME),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => {
        const norm = normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) });
        saveMemoryFallbackOrder(norm);
        return norm;
      });
      const merged = mergeWithFallbackOrders(list);
      const hasNew = !isFirstLoad && merged.length > previousCount;
      previousCount = merged.length;
      isFirstLoad = false;
      onUpdate(merged, hasNew);
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
      const merged = mergeWithFallbackOrders([]);
      onUpdate(merged, false);
    }
  );
}
