import {
  collection,
  doc,
  getDoc,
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

// Store the customer's generated PIN strictly in memory (never in localStorage or sessionStorage - 7.6.2)
const memoryCustomerPins = new Map<string, string>();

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
    storeId: merged.storeId || base.storeId || 'store-1',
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
  if (!auth.currentUser) {
    throw new Error(AR_MESSAGES.auth.loginRequired);
  }

  const idempotencyKey =
    orderInput.idempotencyKey || generateClientIdempotencyKey('order');

  const data = await apiRequest<{ order?: Order }>('/api/create-order', {
    method: 'POST',
    idempotencyKey,
    body: {
      storeId: orderInput.storeId,
      items: orderInput.items.map((it) => ({
        productId: it.productId || it.product?.id || '',
        quantity: it.quantity,
      })),
      couponCode: orderInput.couponCode,
      deliveryAddress: orderInput.deliveryAddress,
      customerName: orderInput.customerName,
      customerPhone: orderInput.customerPhone,
      paymentMethod: 'cash_on_delivery',
      notes: orderInput.notes,
    },
  });

  if (!data?.order) {
    throw new Error(AR_MESSAGES.orders.createFailed);
  }

  if (data.order.deliveryPin) {
    saveCustomerOrderPin(data.order.id, data.order.deliveryPin);
  }

  const normalized = normalizeOrder(data.order);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: normalized }));
  }

  return normalized;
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
    const snap = await getDoc(orderRef);
    const currentData = snap.exists() ? (snap.data() as Order) : fallbackBaseOrder;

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

    await updateDoc(orderRef, updatePayload);
    const merged = normalizeOrder({ ...(currentData || {}), ...updatePayload, id: orderId });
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
      return normalizeOrder({ id: snap.id, ...(snap.data() as Partial<Order>) }, fallback);
    }
  } catch {
    // ignore
  }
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
        onOrderChange(normalized);
      }
    },
    (error) => {
      logFirestoreWarning(error, OperationType.GET, `${COLLECTION_NAME}/${orderId}`);
    }
  );
}

export function subscribeCustomerOrders(
  userId: string,
  onUpdate: (orders: Order[]) => void,
  _customerPhone?: string
): Unsubscribe {
  if (!userId || userId === 'guest') {
    onUpdate([]);
    return () => {};
  }

  const q = query(
    collection(db, COLLECTION_NAME),
    where('customerId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) })
      );
      onUpdate(list);
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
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
      const list = snapshot.docs.map((d) =>
        normalizeOrder({ id: d.id, ...(d.data() as Partial<Order>) })
      );
      const hasNew = !isFirstLoad && list.length > previousCount;
      previousCount = list.length;
      isFirstLoad = false;
      onUpdate(list, hasNew);
    },
    (error) => {
      logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
    }
  );
}
