import { stripUndefinedDeep } from '../firebase/errors';
import { Order, OrderStatus, OrderStatusHistoryEntry } from '../types';
import { convertArabicAndPersianDigits } from '../../shared';

export const ORDER_UPDATED_EVENT = 'orderak-order-updated';
export const FALLBACK_ORDERS_STORAGE_KEY = 'orderak_fallback_orders_v1';
const DELETED_ORDER_IDS_STORAGE_KEY = 'orderak_deleted_order_ids_v1';
const PENDING_SYNC_ORDER_IDS_STORAGE_KEY = 'orderak_pending_sync_order_ids_v1';
export const TEST_PROBE_ORDER_IDS = new Set([
  'order-live-verify-1',
  'test-probe-1',
  'test-invalid-1',
]);

// Store the customer's generated PIN strictly in memory (never in localStorage or sessionStorage)
export const memoryCustomerPins = new Map<string, string>();
export const memoryFallbackOrders = new Map<string, Order>();
const memoryDeletedOrderIds = new Set<string>();
const memoryPendingSyncOrderIds = new Set<string>();

const ORDER_DELETION_PASSWORD = '15112026';

export function normalizeNumericPin(input: string): string {
  return convertArabicAndPersianDigits(input).replace(/\D/g, '');
}

export function verifyOrderDeletionPassword(rawInput: unknown): boolean {
  const normalized = convertArabicAndPersianDigits(String(rawInput ?? '')).trim();
  return normalized === ORDER_DELETION_PASSWORD;
}

export function computeOrderDeliveryPinHash(orderId: string, pin: string): string {
  const cleanOrderId = String(orderId || '').trim();
  const cleanPin = normalizeNumericPin(pin).slice(0, 4);
  const payload = `orderak-delivery-pin-v1:${cleanOrderId}:${cleanPin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i * 31) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function normalizeEgyptianPhone(input: string): string {
  let digits = convertArabicAndPersianDigits(input).replace(/\D/g, '');
  if (digits.startsWith('0020')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('20') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  } else if (digits.length === 10 && /^1[0125]\d{8}$/.test(digits)) {
    digits = '0' + digits;
  }
  return digits;
}

function loadDeletedOrderIds(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(DELETED_ORDER_IDS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string' && id.trim()) {
          memoryDeletedOrderIds.add(id.trim());
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function loadPendingSyncOrderIds(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(PENDING_SYNC_ORDER_IDS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string' && id.trim() && !memoryDeletedOrderIds.has(id.trim())) {
          memoryPendingSyncOrderIds.add(id.trim());
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function writePendingSyncOrderIds(): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = Array.from(memoryPendingSyncOrderIds).slice(-100);
    window.localStorage.setItem(PENDING_SYNC_ORDER_IDS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage errors
  }
}

export function markOrderPendingLocalSync(orderId: string): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId || memoryDeletedOrderIds.has(cleanId)) return;
  memoryPendingSyncOrderIds.add(cleanId);
  writePendingSyncOrderIds();
}

export function markOrderSyncedWithFirestore(orderId: string): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  if (memoryPendingSyncOrderIds.delete(cleanId)) {
    writePendingSyncOrderIds();
  }
}

export function writeFallbackOrdersStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const list = Array.from(memoryFallbackOrders.values())
      .filter((ord) => !memoryDeletedOrderIds.has(ord.id))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50);
    window.localStorage.setItem(FALLBACK_ORDERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function recordDeletedOrderIds(orderIds: string[]): void {
  loadDeletedOrderIds();
  loadPendingSyncOrderIds();
  for (const rawId of orderIds) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    memoryDeletedOrderIds.add(id);
    memoryPendingSyncOrderIds.delete(id);
    memoryFallbackOrders.delete(id);
    memoryCustomerPins.delete(id);
  }
  writePendingSyncOrderIds();
  writeFallbackOrdersStorage();
  if (typeof window !== 'undefined') {
    try {
      const compact = Array.from(memoryDeletedOrderIds).slice(-300);
      window.localStorage.setItem(DELETED_ORDER_IDS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage errors
    }
  }
}

export function loadPersistedFallbackOrders(): void {
  loadDeletedOrderIds();
  loadPendingSyncOrderIds();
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
          !TEST_PROBE_ORDER_IDS.has(item.id) &&
          !memoryDeletedOrderIds.has(item.id)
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

export function saveMemoryFallbackOrder(
  order: Order,
  options?: { fromFirestore?: boolean }
): void {
  if (!order?.id || TEST_PROBE_ORDER_IDS.has(order.id) || memoryDeletedOrderIds.has(order.id)) {
    return;
  }
  if (options?.fromFirestore) {
    markOrderSyncedWithFirestore(order.id);
  }
  const cleanOrder: Order = { ...order };
  delete cleanOrder.deliveryPin;
  memoryFallbackOrders.set(cleanOrder.id, cleanOrder);
  if (typeof window !== 'undefined') {
    writeFallbackOrdersStorage();
    if (!options?.fromFirestore) {
      window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: cleanOrder }));
    }
  }
}

export interface MergeOrdersOptions {
  authoritativeRemote?: boolean;
  authoritativeCustomerUid?: string;
}

export function mergeWithFallbackOrders(
  firestoreOrders: Order[],
  filterFn?: (order: Order) => boolean,
  options?: MergeOrdersOptions
): Order[] {
  loadPersistedFallbackOrders();

  if (options?.authoritativeRemote) {
    const remoteIds = new Set(firestoreOrders.map((o) => o.id));
    let pruned = false;
    for (const [id] of memoryFallbackOrders.entries()) {
      if (!remoteIds.has(id) && !memoryPendingSyncOrderIds.has(id)) {
        memoryFallbackOrders.delete(id);
        pruned = true;
      }
    }
    if (pruned) {
      writeFallbackOrdersStorage();
    }
  } else if (options?.authoritativeCustomerUid) {
    const remoteIds = new Set(firestoreOrders.map((o) => o.id));
    let pruned = false;
    for (const [id, ord] of memoryFallbackOrders.entries()) {
      if (
        ord.customerId === options.authoritativeCustomerUid &&
        !remoteIds.has(id) &&
        !memoryPendingSyncOrderIds.has(id)
      ) {
        memoryFallbackOrders.delete(id);
        pruned = true;
      }
    }
    if (pruned) {
      writeFallbackOrdersStorage();
    }
  }

  const byId = new Map<string, Order>();

  const acceptOrder = (ord: Order) => {
    if (
      !TEST_PROBE_ORDER_IDS.has(ord.id) &&
      !memoryDeletedOrderIds.has(ord.id) &&
      (!filterFn || filterFn(ord))
    ) {
      byId.set(ord.id, ord);
    }
  };

  for (const ord of memoryFallbackOrders.values()) acceptOrder(ord);
  for (const ord of firestoreOrders) acceptOrder(ord);

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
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
      actor: currentStatus === 'preparing' ? 'store' : 'admin',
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

  return stripUndefinedDeep({
    ...merged,
    statusHistory: mergedHistory,
    id: merged.id || base.id || `order-${Date.now()}`,
    orderNumber: merged.orderNumber || base.orderNumber || 'ORDK-2026-1001',
    customerId: merged.customerId || base.customerId || '',
    customerName: merged.customerName || base.customerName || 'عميل أوردرك',
    customerPhone: merged.customerPhone || base.customerPhone || '',
    deliveryAddress: merged.deliveryAddress || base.deliveryAddress || 'فاقوس',
    storeId: merged.storeId || base.storeId || 'store-doner-ali',
    storeName: merged.storeName || base.storeName || 'متجر أوردرك فاقوس',
    items: safeItems,
    subtotal: typeof merged.subtotal === 'number' ? merged.subtotal : Number(base.subtotal) || 0,
    deliveryFee:
      typeof merged.deliveryFee === 'number' ? merged.deliveryFee : Number(base.deliveryFee) || 0,
    deliveryFeeSetByAdmin:
      typeof merged.deliveryFeeSetByAdmin === 'boolean'
        ? merged.deliveryFeeSetByAdmin
        : typeof base.deliveryFeeSetByAdmin === 'boolean'
        ? base.deliveryFeeSetByAdmin
        : false,
    discount: typeof merged.discount === 'number' ? merged.discount : Number(base.discount) || 0,
    total: typeof merged.total === 'number' ? merged.total : Number(base.total) || 0,
    paymentMethod: merged.paymentMethod || base.paymentMethod || 'cash_on_delivery',
    paymentStatus: merged.paymentStatus || base.paymentStatus || 'unpaid',
    status: resolvedStatus,
    createdAt,
    updatedAt,
  } as Order);
}

export function playNewOrderAlertSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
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

export function clearMemoryOrdersForTests(): void {
  memoryFallbackOrders.clear();
  memoryDeletedOrderIds.clear();
  memoryPendingSyncOrderIds.clear();
  memoryCustomerPins.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(FALLBACK_ORDERS_STORAGE_KEY);
      window.localStorage.removeItem(DELETED_ORDER_IDS_STORAGE_KEY);
      window.localStorage.removeItem(PENDING_SYNC_ORDER_IDS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}
