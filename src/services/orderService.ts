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
import {
  ORDER_UPDATED_EVENT,
  FALLBACK_ORDERS_STORAGE_KEY,
  TEST_PROBE_ORDER_IDS,
  memoryCustomerPins,
  memoryFallbackOrders,
  computeOrderDeliveryPinHash,
  normalizeEgyptianPhone,
  markOrderPendingLocalSync,
  markOrderSyncedWithFirestore,
  recordDeletedOrderIds,
  loadPersistedFallbackOrders,
  writeFallbackOrdersStorage,
  saveMemoryFallbackOrder,
  mergeWithFallbackOrders,
  saveCustomerOrderPin,
  getOrderDeliveryPin,
  isOrderPrepaid,
  normalizeOrder,
  playNewOrderAlertSound,
  generateOrderNumber,
  clearMemoryOrdersForTests,
  verifyOrderDeletionPassword,
} from './orderHelpers';

export {
  ORDER_UPDATED_EVENT,
  normalizeEgyptianPhone,
  saveMemoryFallbackOrder,
  mergeWithFallbackOrders,
  saveCustomerOrderPin,
  getOrderDeliveryPin,
  isOrderPrepaid,
  normalizeOrder,
  playNewOrderAlertSound,
  generateOrderNumber,
  clearMemoryOrdersForTests,
  verifyOrderDeletionPassword,
};

const COLLECTION_NAME = 'orders';

export const DEFAULT_STATUS_NOTES: Partial<Record<OrderStatus, string>> =
  AR_MESSAGES.orders.statusNotes;

function resolveFormattedAddress(address: Order['deliveryAddress']): string {
  const rawAddressText =
    typeof address === 'string'
      ? address.trim() || 'فاقوس'
      : [address?.city, address?.district, address?.street, address?.building, address?.details]
          .filter(Boolean)
          .join(' - ') || 'فاقوس';

  return rawAddressText.length >= 5
    ? rawAddressText.slice(0, 400)
    : `فاقوس - ${rawAddressText}`.slice(0, 400);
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

  const formattedAddress = resolveFormattedAddress(orderInput.deliveryAddress);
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
    ...(typeof it.originalUnitPrice === 'number'
      ? { originalUnitPrice: Math.max(0, Number(it.originalUnitPrice) || 0) }
      : {}),
    unitPrice: Math.max(0, Number(it.unitPrice) || 0),
    totalPrice: Math.max(0, Number(it.totalPrice) || 0),
    ...(typeof it.discountPercent === 'number' && it.discountPercent > 0
      ? { discountPercent: it.discountPercent }
      : {}),
    ...(typeof it.discountAmount === 'number' && it.discountAmount > 0
      ? { discountAmount: it.discountAmount }
      : {}),
    ...(it.appliedDiscountId ? { appliedDiscountId: it.appliedDiscountId } : {}),
    ...(it.appliedDiscountTitle ? { appliedDiscountTitle: it.appliedDiscountTitle } : {}),
    ...(it.appliedDiscountScope ? { appliedDiscountScope: it.appliedDiscountScope } : {}),
    ...(it.storeId ? { storeId: it.storeId } : {}),
    ...(it.storeName ? { storeName: it.storeName } : {}),
    ...(it.selectedOptions && it.selectedOptions.length > 0
      ? { selectedOptions: it.selectedOptions }
      : {}),
    ...(it.selectedOptionsSummary ? { selectedOptionsSummary: it.selectedOptionsSummary } : {}),
    ...(it.customerNotes ? { customerNotes: it.customerNotes } : {}),
  }));

  const rawDeliveryFee = orderInput.deliveryFeeSetByAdmin
    ? Math.max(0, Number(orderInput.deliveryFee) || 0)
    : 0;
  const rawSubtotal = Math.max(0, Number(orderInput.subtotal) || 0);
  const rawOriginalSubtotal =
    typeof orderInput.originalSubtotal === 'number' && orderInput.originalSubtotal >= rawSubtotal
      ? orderInput.originalSubtotal
      : rawSubtotal;
  const rawPromotionSavings = Math.max(0, Number(orderInput.promotionSavings) || 0);
  const rawDiscount = Math.max(0, Number(orderInput.discount) || 0);
  const rawTotal = orderInput.deliveryFeeSetByAdmin
    ? Math.max(0, rawSubtotal + rawDeliveryFee - rawDiscount)
    : Math.max(0, rawSubtotal - rawDiscount);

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
          originalSubtotal: rawOriginalSubtotal,
          subtotal: rawSubtotal,
          deliveryFee: rawDeliveryFee,
          deliveryFeeSetByAdmin: Boolean(orderInput.deliveryFeeSetByAdmin),
          promotionSavings: rawPromotionSavings,
          discount: rawDiscount,
          total: rawTotal,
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
    originalSubtotal: rawOriginalSubtotal,
    deliveryFee: rawDeliveryFee,
    deliveryFeeSetByAdmin: Boolean(orderInput.deliveryFeeSetByAdmin),
    promotionSavings: rawPromotionSavings,
    total: rawTotal,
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
  markOrderPendingLocalSync(normalized.id);
  saveMemoryFallbackOrder(normalized);

  if (persistedOnServer) {
    markOrderSyncedWithFirestore(normalized.id);
  } else {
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
      originalSubtotal: Math.max(0, Number(normalized.originalSubtotal) || 0),
      subtotal: Math.max(0, Number(normalized.subtotal) || 0),
      promotionSavings: Math.max(0, Number(normalized.promotionSavings) || 0),
      deliveryFee: normalized.deliveryFeeSetByAdmin
        ? Math.max(0, Number(normalized.deliveryFee) || 0)
        : 0,
      deliveryFeeSetByAdmin: Boolean(normalized.deliveryFeeSetByAdmin),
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
        markOrderSyncedWithFirestore(normalized.id);
      } catch (firstErr) {
        await new Promise((r) => setTimeout(r, 400));
        try {
          await setDoc(doc(db, COLLECTION_NAME, normalized.id), cleanFirestoreDoc);
          markOrderSyncedWithFirestore(normalized.id);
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

  saveGuestContact({ name: safeCustomerName, phone: validPhone });
  void upsertCustomerProfileFromOrder(resultOrder);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT, { detail: resultOrder }));
  }

  return resultOrder;
}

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

  return { valid: false, error: AR_MESSAGES.orders.pinInvalidError };
}

export async function getOrderById(orderId: string, fallback?: Order): Promise<Order | null> {
  try {
    const snap = await getDoc(doc(db, COLLECTION_NAME, orderId));
    if (snap.exists()) {
      const normalized = normalizeOrder(
        { ...(snap.data() as Partial<Order>), id: snap.id },
        fallback
      );
      saveMemoryFallbackOrder(normalized, { fromFirestore: true });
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
        saveMemoryFallbackOrder(normalized, { fromFirestore: true });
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

export function linkGuestOrdersToAccount(userId: string, phoneNumber?: string): number {
  if (!userId || userId === 'guest') return 0;
  loadPersistedFallbackOrders();
  const cleanPhone = normalizeEgyptianPhone(phoneNumber || getSavedGuestContact().phone || '');
  let linkedCount = 0;

  for (const [id, ord] of memoryFallbackOrders.entries()) {
    const ordPhone = normalizeEgyptianPhone(ord.customerPhone || '');
    const isSamePhone = Boolean(cleanPhone && ordPhone === cleanPhone);
    const isGuestOnDevice = ord.customerId.startsWith('guest-');
    if (ord.customerId !== userId && (isSamePhone || (!cleanPhone && isGuestOnDevice))) {
      memoryFallbackOrders.set(id, { ...ord, customerId: userId });
      linkedCount += 1;
    }
  }

  if (linkedCount > 0 && typeof window !== 'undefined') {
    writeFallbackOrdersStorage();
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT));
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
    const emitGuest = () => onUpdate(mergeWithFallbackOrders([], matchesCustomer));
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

  const initialMerged = mergeWithFallbackOrders([], matchesCustomer);
  if (initialMerged.length > 0) {
    onUpdate(initialMerged);
  }

  let latestRemote: Order[] = [];
  let hasAuthoritativeCustomerSnapshot = false;
  const q = query(
    collection(db, COLLECTION_NAME),
    where('customerId', '==', userId),
    limit(100)
  );

  const unsubSnapshot = onSnapshot(
    q,
    (snapshot) => {
      hasAuthoritativeCustomerSnapshot = true;
      const list = snapshot.docs.map((d) => {
        const norm = normalizeOrder({ ...(d.data() as Partial<Order>), id: d.id });
        saveMemoryFallbackOrder(norm, { fromFirestore: true });
        return norm;
      });
      latestRemote = list;
      onUpdate(
        mergeWithFallbackOrders(list, matchesCustomer, {
          authoritativeCustomerUid: userId,
        })
      );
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
    onUpdate(
      mergeWithFallbackOrders(
        latestRemote,
        matchesCustomer,
        hasAuthoritativeCustomerSnapshot ? { authoritativeCustomerUid: userId } : undefined
      )
    );
  };
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) {
      onUpdate(
        mergeWithFallbackOrders(
          latestRemote,
          matchesCustomer,
          hasAuthoritativeCustomerSnapshot ? { authoritativeCustomerUid: userId } : undefined
        )
      );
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

function collectValidSnapshotOrders(
  docs: { id: string; data: () => unknown }[]
): Order[] {
  const list: Order[] = [];
  docs.forEach((d) => {
    if (TEST_PROBE_ORDER_IDS.has(d.id)) {
      deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
      return;
    }
    const norm = normalizeOrder({ ...(d.data() as Partial<Order>), id: d.id });
    saveMemoryFallbackOrder(norm, { fromFirestore: true });
    list.push(norm);
  });
  return list;
}

export async function refreshAllOrdersNow(): Promise<Order[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME), limit(100));
    const snap = await getDocs(q);
    return mergeWithFallbackOrders(collectValidSnapshotOrders(snap.docs), undefined, {
      authoritativeRemote: true,
    });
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
  let hasAuthoritativeSnapshot = false;
  let activeSnapshotUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let isDisposed = false;

  const emitMerged = (remoteList: Order[], isAuthoritative: boolean) => {
    if (isDisposed) return;
    latestRemoteList = remoteList;
    const merged = mergeWithFallbackOrders(
      remoteList,
      undefined,
      isAuthoritative ? { authoritativeRemote: true } : undefined
    );
    const hasNew = !isFirstLoad && merged.length > previousCount;
    previousCount = merged.length;
    isFirstLoad = false;
    onUpdate(merged, hasNew);
  };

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
        hasAuthoritativeSnapshot = true;
        emitMerged(collectValidSnapshotOrders(snapshot.docs), true);
      },
      (error) => {
        logFirestoreWarning(error, OperationType.LIST, COLLECTION_NAME);
        emitMerged(latestRemoteList, hasAuthoritativeSnapshot);
        if (!isDisposed) {
          retryTimer = setTimeout(startSnapshotListener, 2500);
        }
      }
    );
  };

  startSnapshotListener();

  const authUnsub = onAuthStateChanged(auth, (user) => {
    if (isDisposed || !user) return;
    user
      .getIdToken()
      .then(() => {
        if (!isDisposed) startSnapshotListener();
      })
      .catch(() => {});
  });

  const handleLocalOrderEvent = () => emitMerged(latestRemoteList, hasAuthoritativeSnapshot);
  const handleStorageEvent = (e: StorageEvent) => {
    if (!e.key || e.key === FALLBACK_ORDERS_STORAGE_KEY) {
      emitMerged(latestRemoteList, hasAuthoritativeSnapshot);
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

function mapDeleteOrderError(error: unknown): Error {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  if (
    code.includes('permission-denied') ||
    code.includes('unauthenticated') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  ) {
    return new Error(
      'ليس لديك صلاحية حذف الطلبات من السحابة. تأكد من تسجيل الدخول بحساب أدمن مفعّل البريد الإلكتروني.'
    );
  }
  return new Error('تعذر حذف الطلب من قاعدة البيانات. تحقق من اتصال الإنترنت وأعد المحاولة.');
}

export async function deleteOrderById(orderId: string): Promise<boolean> {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return false;

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, cleanId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${cleanId}`);
    throw mapDeleteOrderError(error);
  }

  recordDeletedOrderIds([cleanId]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT));
  }
  return true;
}

export async function deleteOrdersBulk(orderIds: string[]): Promise<number> {
  const uniqueIds = Array.from(
    new Set(orderIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return 0;

  const succeededIds: string[] = [];
  let firstError: unknown = null;

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        await deleteDoc(doc(db, COLLECTION_NAME, id));
        succeededIds.push(id);
      } catch (error) {
        if (!firstError) firstError = error;
        logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
      }
    })
  );

  if (succeededIds.length > 0) {
    recordDeletedOrderIds(succeededIds);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ORDER_UPDATED_EVENT));
    }
  }

  if (firstError) {
    const mapped = mapDeleteOrderError(firstError);
    if (succeededIds.length > 0) {
      throw new Error(
        `تم حذف ${succeededIds.length} طلب وتعذر حذف ${uniqueIds.length - succeededIds.length} طلب: ${mapped.message}`
      );
    }
    throw mapped;
  }

  return succeededIds.length;
}

export async function deleteOrderWithPassword(
  orderId: string,
  password: string
): Promise<boolean> {
  if (!verifyOrderDeletionPassword(password)) {
    throw new Error('كلمة مرور الحذف غير صحيحة.');
  }
  return deleteOrderById(orderId);
}

export async function deleteOrdersBulkWithPassword(
  orderIds: string[],
  password: string
): Promise<number> {
  if (!verifyOrderDeletionPassword(password)) {
    throw new Error('كلمة مرور الحذف غير صحيحة.');
  }
  return deleteOrdersBulk(orderIds);
}
