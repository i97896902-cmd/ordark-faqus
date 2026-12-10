import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Order,
  OrderStatus,
  PaymentStatus,
} from '../../../types';
import {
  subscribeAllOrders,
  refreshAllOrdersNow,
  updateOrderStatus,
  deleteOrderWithPassword,
  deleteOrdersBulkWithPassword,
  verifyOrderDeletionPassword,
  playNewOrderAlertSound,
} from '../../../services/orderService';
import {
  updateOrderPaymentStatus,
  modifyOrderDetails,
  confirmOrderAndSetDeliveryFee,
} from '../../../services/adminService';
import { exportOrdersToExcelCsv } from '../../../utils/excelExport';
import { awardOrderCashback } from '../../../services/walletService';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  OrderQueueFilter,
  isOrderActive,
  recordAdminActivity,
} from '../adminConstants';

const SOUND_MUTE_STORAGE_KEY = 'orderak_admin_sound_muted';

interface UseAdminOrdersOptions {
  initialExpandedOrderId?: string | null;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

export interface TodayAdminStats {
  activeCount: number;
  newCount: number;
  preparingCount: number;
  outForDeliveryCount: number;
  inProgressCount: number;
  todayTotalCount: number;
  completedTodayCount: number;
  cancelledTodayCount: number;
  todayRevenue: number;
  todayAvgOrder: number;
}

export function computeTodayAdminStats(orders: Order[], nowMs = Date.now()): TodayAdminStats {
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();

  let newCount = 0;
  let preparingCount = 0;
  let outForDeliveryCount = 0;
  let inProgressCount = 0;
  let todayTotalCount = 0;
  let completedTodayCount = 0;
  let cancelledTodayCount = 0;
  let todayRevenue = 0;
  let todayValidOrderCount = 0;
  let todayValidDeliverySum = 0;

  orders.forEach((o) => {
    const createdMs = new Date(o.createdAt).getTime();
    const isToday = !Number.isNaN(createdMs) && createdMs >= todayMs;
    const deliveryFee = Math.max(0, Number(o.deliveryFee) || 0);

    if (o.status === 'new' || o.status === 'under_review') {
      newCount += 1;
    } else if (o.status === 'accepted' || o.status === 'preparing') {
      preparingCount += 1;
      inProgressCount += 1;
    } else if (o.status === 'out_for_delivery') {
      outForDeliveryCount += 1;
      inProgressCount += 1;
    }

    if (isToday) {
      todayTotalCount += 1;
      if (o.status === 'delivered') {
        completedTodayCount += 1;
        todayRevenue += deliveryFee;
      } else if (o.status === 'rejected' || o.status === 'cancelled') {
        cancelledTodayCount += 1;
      }
      if (o.status !== 'rejected' && o.status !== 'cancelled') {
        todayValidOrderCount += 1;
        todayValidDeliverySum += deliveryFee;
      }
    }
  });

  const activeCount = newCount + preparingCount + outForDeliveryCount;
  const todayAvgOrder =
    completedTodayCount > 0
      ? Math.round(todayRevenue / completedTodayCount)
      : todayValidOrderCount > 0
      ? Math.round(todayValidDeliverySum / todayValidOrderCount)
      : 0;

  return {
    activeCount,
    newCount,
    preparingCount,
    outForDeliveryCount,
    inProgressCount,
    todayTotalCount,
    completedTodayCount,
    cancelledTodayCount,
    todayRevenue,
    todayAvgOrder,
  };
}

export function useAdminOrders({
  initialExpandedOrderId,
  actorName,
  onNotify,
  onActivityLogged,
}: UseAdminOrdersOptions) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [queueFilter, setQueueFilter] = useState<OrderQueueFilter>('active');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    initialExpandedOrderId || null
  );
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Sound mute state persisted in sessionStorage
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const soundMutedRef = useRef(soundMuted);
  useEffect(() => {
    soundMutedRef.current = soundMuted;
    try {
      sessionStorage.setItem(SOUND_MUTE_STORAGE_KEY, String(soundMuted));
    } catch {
      // ignore
    }
  }, [soundMuted]);

  // Reject / Cancel Modal state
  const [rejectingOrder, setRejectingOrder] = useState<{
    order: Order;
    mode: 'rejected' | 'cancelled';
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Edit Order Modal state
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editOrderItems, setEditOrderItems] = useState<Order['items']>([]);
  const [editOrderDeliveryFee, setEditOrderDeliveryFee] = useState<number>(0);
  const [editOrderDiscount, setEditOrderDiscount] = useState<number>(0);
  const [editOrderNotes, setEditOrderNotes] = useState<string>('');
  const [isSavingOrderEdit, setIsSavingOrderEdit] = useState(false);

  // Receipt Image Preview Modal
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Accept / Set Delivery Fee Modal state
  const [acceptingOrderWithFee, setAcceptingOrderWithFee] = useState<Order | null>(null);
  const [acceptDeliveryFeeInput, setAcceptDeliveryFeeInput] = useState<string>('');
  const [acceptFeeNotesInput, setAcceptFeeNotesInput] = useState<string>('');
  const [isConfirmingOrderFee, setIsConfirmingOrderFee] = useState(false);

  // Delete Order(s) Confirmation Modal state
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [deletePasswordInput, setDeletePasswordInput] = useState('');
  const [deletePasswordError, setDeletePasswordError] = useState('');
  const [isDeletingOrders, setIsDeletingOrders] = useState(false);
  const isDeletingOrdersRef = useRef(isDeletingOrders);
  useEffect(() => {
    isDeletingOrdersRef.current = isDeletingOrders;
  }, [isDeletingOrders]);

  // Tick every 30s to keep waiting-time minutes accurate
  const [, setNowTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNowTick((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  // Open specific order if initialExpandedOrderId changes
  useEffect(() => {
    if (initialExpandedOrderId) {
      setQueueFilter('all');
      setPaymentFilter('all');
      setSearchQuery('');
      setExpandedOrderId(initialExpandedOrderId);
    }
  }, [initialExpandedOrderId]);

  // Keep track of expanded order ID in a ref so we don't re-sort under the user's hand
  const expandedOrderIdRef = useRef<string | null>(expandedOrderId);
  useEffect(() => {
    expandedOrderIdRef.current = expandedOrderId;
  }, [expandedOrderId]);

  const frozenOrderIdsRef = useRef<string[] | null>(null);
  useEffect(() => {
    if (!expandedOrderId) {
      frozenOrderIdsRef.current = null;
    }
  }, [expandedOrderId]);

  // Real-time Firestore subscription + visibilitychange auto-refresh
  useEffect(() => {
    const knownIds = new Set<string>();
    let initialized = false;

    const unsub = subscribeAllOrders((allOrders) => {
      if (initialized) {
        const newlyArrived = allOrders.filter((o) => !knownIds.has(o.id));
        if (newlyArrived.length > 0) {
          if (!soundMutedRef.current) {
            playNewOrderAlertSound();
          }
          const newest = newlyArrived[0];
          if (newest) {
            onNotify(
              `وصل طلب جديد (#${newest.orderNumber}) من ${newest.customerName} — ${newest.storeName}`,
              'success'
            );
          }
        }
      }
      allOrders.forEach((o) => knownIds.add(o.id));
      initialized = true;
      setOrders(allOrders);
    });

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshAllOrdersNow()
          .then((fresh) => {
            fresh.forEach((o) => knownIds.add(o.id));
            setOrders(fresh);
          })
          .catch(() => {});
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      unsub();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [onNotify]);

  const handleRefreshOrders = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const fresh = await refreshAllOrdersNow();
      setOrders(fresh);
      onNotify(`تم تحديث قائمة الطلبات (${fresh.length} طلب)`, 'success');
    } catch {
      onNotify('تعذر تحديث الطلبات حالياً. تحقق من الاتصال.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  }, [onNotify]);

  // Today's KPI Strip
  const todayStats = useMemo(() => computeTodayAdminStats(orders), [orders]);

  // Queue counts for filter chips
  const queueCounts = useMemo(() => {
    const counts: Record<OrderQueueFilter, number> = {
      active: 0,
      all: orders.length,
      new: 0,
      preparing: 0,
      out_for_delivery: 0,
      delivered: 0,
      rejected_cancelled: 0,
    };

    orders.forEach((o) => {
      if (isOrderActive(o.status)) counts.active += 1;
      if (o.status === 'new' || o.status === 'under_review') counts.new += 1;
      if (o.status === 'accepted' || o.status === 'preparing') counts.preparing += 1;
      if (o.status === 'out_for_delivery') counts.out_for_delivery += 1;
      if (o.status === 'delivered') counts.delivered += 1;
      if (o.status === 'rejected' || o.status === 'cancelled') counts.rejected_cancelled += 1;
    });

    return counts;
  }, [orders]);

  // Filtered & sorted orders (stabilized when a card is open)
  const filteredOrders = useMemo(() => {
    const matching = orders.filter((o) => {
      if (queueFilter === 'active' && !isOrderActive(o.status)) return false;
      if (queueFilter === 'new' && o.status !== 'new' && o.status !== 'under_review') return false;
      if (queueFilter === 'preparing' && o.status !== 'accepted' && o.status !== 'preparing')
        return false;
      if (queueFilter === 'out_for_delivery' && o.status !== 'out_for_delivery') return false;
      if (queueFilter === 'delivered' && o.status !== 'delivered') return false;
      if (
        queueFilter === 'rejected_cancelled' &&
        o.status !== 'rejected' &&
        o.status !== 'cancelled'
      )
        return false;

      if (paymentFilter !== 'all' && (o.paymentStatus || 'unpaid') !== paymentFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchNum = o.orderNumber.toLowerCase().includes(q);
        const matchName = o.customerName.toLowerCase().includes(q);
        const matchPhone = o.customerPhone.includes(q);
        const matchStore = o.storeName.toLowerCase().includes(q);
        if (!matchNum && !matchName && !matchPhone && !matchStore) return false;
      }

      return true;
    });

    // If an order card is currently expanded, freeze the relative order of existing items so the list never jumps under the user's hand
    if (expandedOrderId && frozenOrderIdsRef.current) {
      const posMap = new Map<string, number>();
      frozenOrderIdsRef.current.forEach((id, idx) => posMap.set(id, idx));
      return [...matching].sort((a, b) => {
        const posA = posMap.get(a.id);
        const posB = posMap.get(b.id);
        if (posA !== undefined && posB !== undefined) return posA - posB;
        if (posA !== undefined) return -1;
        if (posB !== undefined) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }

    // Active / action-required queue sorts oldest waiting first ("الأقدم الأول")
    const sorted = [...matching].sort((a, b) => {
      if (queueFilter === 'active' || queueFilter === 'new') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      const aIsUnhandled = a.status === 'new' || a.status === 'under_review';
      const bIsUnhandled = b.status === 'new' || b.status === 'under_review';
      if (aIsUnhandled !== bIsUnhandled) return aIsUnhandled ? -1 : 1;
      if (aIsUnhandled && bIsUnhandled) {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    if (expandedOrderId) {
      frozenOrderIdsRef.current = sorted.map((o) => o.id);
    }

    return sorted;
  }, [orders, queueFilter, paymentFilter, searchQuery, expandedOrderId]);

  const handleUpdateOrderStatus = useCallback(
    async (
      orderId: string,
      newStatus: OrderStatus,
      reason?: string,
      customSuccessMessage?: string
    ) => {
      setActionLoadingId(orderId);
      try {
        const targetOrder = orders.find((o) => o.id === orderId);
        const nowIso = new Date().toISOString();
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: newStatus,
                  updatedAt: nowIso,
                  ...(reason ? { rejectionReason: reason } : {}),
                  ...(newStatus === 'delivered' ? { paymentStatus: 'paid' as PaymentStatus } : {}),
                }
              : o
          )
        );

        const updated = await updateOrderStatus(
          orderId,
          newStatus,
          reason,
          undefined,
          targetOrder,
          true
        );
        if (updated) {
          setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        }

        if (
          newStatus === 'delivered' &&
          targetOrder?.customerId &&
          !targetOrder.customerId.startsWith('guest-')
        ) {
          await awardOrderCashback(targetOrder).catch(() => {});
        }

        const label = ORDER_STATUS_LABELS[newStatus];
        recordAdminActivity(
          `تغيير حالة الطلب إلى «${label}»`,
          targetOrder ? `#${targetOrder.orderNumber} (${targetOrder.storeName})` : orderId,
          actorName
        );
        onActivityLogged();

        onNotify(customSuccessMessage || `تم تحديث حالة الطلب إلى «${label}»`, 'success');
      } catch (err) {
        onNotify(
          'تعذر تحديث حالة الطلب بسبب انقطاع الاتصال. تحقق من الإنترنت وأعد المحاولة.',
          'error'
        );
        console.warn(err);
      } finally {
        setActionLoadingId(null);
      }
    },
    [orders, actorName, onNotify, onActivityLogged]
  );

  const handleUpdatePaymentStatus = useCallback(
    async (orderId: string, newPaymentStatus: PaymentStatus, notes?: string) => {
      setActionLoadingId(orderId);
      try {
        const targetOrder = orders.find((o) => o.id === orderId);
        const nowIso = new Date().toISOString();
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ? { ...o, paymentStatus: newPaymentStatus, updatedAt: nowIso } : o
          )
        );
        const updated = await updateOrderPaymentStatus(
          orderId,
          newPaymentStatus,
          notes,
          targetOrder
        );
        if (updated) {
          setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        }
        const label = PAYMENT_STATUS_LABELS[newPaymentStatus];
        recordAdminActivity(
          `تحديث حالة الدفع إلى «${label}»`,
          targetOrder ? `#${targetOrder.orderNumber}` : orderId,
          actorName
        );
        onActivityLogged();
        onNotify(`تم تحديث حالة الدفع إلى «${label}»`, 'success');
      } catch {
        onNotify('تعذر تحديث حالة الدفع. يرجى التحقق من الاتصال والمحاولة ثانية.', 'error');
      } finally {
        setActionLoadingId(null);
      }
    },
    [orders, actorName, onNotify, onActivityLogged]
  );

  const handleOpenEditOrder = useCallback((order: Order) => {
    setEditingOrder(order);
    setEditOrderItems(JSON.parse(JSON.stringify(order.items)));
    setEditOrderDeliveryFee(order.deliveryFee);
    setEditOrderDiscount(order.discount);
    setEditOrderNotes(order.adminModificationNotes || '');
  }, []);

  const handleSaveOrderEdit = useCallback(async () => {
    if (!editingOrder) return;
    setIsSavingOrderEdit(true);
    try {
      const updated = await modifyOrderDetails(
        editingOrder.id,
        {
          items: editOrderItems,
          deliveryFee: Number(editOrderDeliveryFee),
          discount: Number(editOrderDiscount),
          adminModificationNotes: editOrderNotes.trim(),
        },
        editingOrder
      );
      if (updated) {
        setOrders((prev) => prev.map((o) => (o.id === editingOrder.id ? updated : o)));
      }
      recordAdminActivity(
        'تعديل أصناف أو رسوم الطلب',
        `#${editingOrder.orderNumber} (${editingOrder.storeName})`,
        actorName
      );
      onActivityLogged();
      setEditingOrder(null);
      onNotify('تم حفظ تعديلات الطلب', 'success');
    } catch {
      onNotify('تعذر حفظ تعديلات الطلب. تحقق من الاتصال وأعد المحاولة.', 'error');
    } finally {
      setIsSavingOrderEdit(false);
    }
  }, [
    editingOrder,
    editOrderItems,
    editOrderDeliveryFee,
    editOrderDiscount,
    editOrderNotes,
    actorName,
    onNotify,
    onActivityLogged,
  ]);

  const handleOpenAcceptWithFee = useCallback((order: Order) => {
    setAcceptingOrderWithFee(order);
    setAcceptDeliveryFeeInput(
      order.deliveryFeeSetByAdmin ? String(order.deliveryFee ?? 0) : ''
    );
    setAcceptFeeNotesInput('');
  }, []);

  const handleConfirmAcceptWithFee = useCallback(async () => {
    if (!acceptingOrderWithFee) return;
    const parsedFee = Number(acceptDeliveryFeeInput);
    if (
      acceptDeliveryFeeInput.trim() === '' ||
      !Number.isFinite(parsedFee) ||
      parsedFee < 0 ||
      parsedFee > 500
    ) {
      onNotify('يرجى إدخال سعر توصيل صحيح (من 0 إلى 500 ج.م).', 'error');
      return;
    }

    setIsConfirmingOrderFee(true);
    try {
      const updated = await confirmOrderAndSetDeliveryFee(
        acceptingOrderWithFee.id,
        parsedFee,
        {
          notes: acceptFeeNotesInput.trim() || undefined,
          fallbackBaseOrder: acceptingOrderWithFee,
        }
      );
      if (updated) {
        setOrders((prev) =>
          prev.map((o) => (o.id === acceptingOrderWithFee.id ? updated : o))
        );
      }
      recordAdminActivity(
        `تأكيد الطلب وتحديد التوصيل (${parsedFee} ج.م)`,
        `#${acceptingOrderWithFee.orderNumber} (${acceptingOrderWithFee.customerName})`,
        actorName
      );
      onActivityLogged();
      setAcceptingOrderWithFee(null);
      setAcceptDeliveryFeeInput('');
      setAcceptFeeNotesInput('');
      onNotify(
        `تم تأكيد الطلب وتحديد رسوم التوصيل (${parsedFee} ج.م) وإظهارها للعميل`,
        'success'
      );
    } catch {
      onNotify('تعذر تأكيد الطلب وتحديد سعر التوصيل.', 'error');
    } finally {
      setIsConfirmingOrderFee(false);
    }
  }, [
    acceptingOrderWithFee,
    acceptDeliveryFeeInput,
    acceptFeeNotesInput,
    actorName,
    onActivityLogged,
    onNotify,
  ]);

  const handleExportOrdersExcel = useCallback(() => {
    const targetOrders = filteredOrders.length > 0 ? filteredOrders : orders;
    if (targetOrders.length === 0) {
      onNotify('لا توجد طلبات متاحة للتصدير حالياً.', 'error');
      return;
    }
    exportOrdersToExcelCsv(targetOrders);
    recordAdminActivity(
      'تصدير شيت Excel للطلبات',
      `${targetOrders.length} طلب`,
      actorName
    );
    onActivityLogged();
    onNotify(`تم تصدير ${targetOrders.length} طلب إلى ملف Excel بنجاح`, 'success');
  }, [filteredOrders, orders, actorName, onActivityLogged, onNotify]);

  const handleOpenDeleteSingleOrder = useCallback((order: Order) => {
    setConfirmBulkDeleteOpen(false);
    setDeletePasswordInput('');
    setDeletePasswordError('');
    setDeletingOrder(order);
  }, []);

  const handleCloseDeleteSingleOrder = useCallback(() => {
    if (isDeletingOrdersRef.current) return;
    setDeletingOrder(null);
    setDeletePasswordInput('');
    setDeletePasswordError('');
  }, []);

  const handleOpenDeleteBulkOrders = useCallback(() => {
    setDeletingOrder(null);
    setDeletePasswordInput('');
    setDeletePasswordError('');
    setConfirmBulkDeleteOpen(true);
  }, []);

  const handleCloseDeleteBulkOrders = useCallback(() => {
    if (isDeletingOrdersRef.current) return;
    setConfirmBulkDeleteOpen(false);
    setDeletePasswordInput('');
    setDeletePasswordError('');
  }, []);

  const handleChangeDeletePassword = useCallback((value: string) => {
    setDeletePasswordInput(value);
    setDeletePasswordError((prev) => (prev ? '' : prev));
  }, []);

  const handleConfirmDeleteSingleOrder = useCallback(async () => {
    if (!deletingOrder) return;
    if (!deletePasswordInput.trim()) {
      setDeletePasswordError('يرجى إدخال كلمة مرور الحذف للمتابعة.');
      return;
    }
    if (!verifyOrderDeletionPassword(deletePasswordInput)) {
      setDeletePasswordError('كلمة المرور غير صحيحة.');
      return;
    }

    setIsDeletingOrders(true);
    setDeletePasswordError('');
    try {
      const target = deletingOrder;
      await deleteOrderWithPassword(target.id, deletePasswordInput);
      setOrders((prev) => prev.filter((o) => o.id !== target.id));
      if (expandedOrderId === target.id) {
        setExpandedOrderId(null);
      }
      recordAdminActivity(
        'حذف طلب نهائياً',
        `#${target.orderNumber} (${target.customerName})`,
        actorName
      );
      onActivityLogged();
      setDeletingOrder(null);
      setDeletePasswordInput('');
      onNotify(`تم حذف الطلب #${target.orderNumber} بنجاح`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('كلمة مرور')) {
        setDeletePasswordError(msg);
      } else {
        const displayMsg = msg || 'تعذر حذف الطلب من قاعدة البيانات. حاول مرة أخرى.';
        setDeletePasswordError(displayMsg);
        onNotify(displayMsg, 'error');
      }
    } finally {
      setIsDeletingOrders(false);
    }
  }, [
    deletingOrder,
    deletePasswordInput,
    expandedOrderId,
    actorName,
    onActivityLogged,
    onNotify,
  ]);

  const handleConfirmDeleteBulkOrders = useCallback(async () => {
    const targetIds = filteredOrders.map((o) => o.id);
    if (targetIds.length === 0) {
      setConfirmBulkDeleteOpen(false);
      setDeletePasswordInput('');
      setDeletePasswordError('');
      return;
    }
    if (!deletePasswordInput.trim()) {
      setDeletePasswordError('يرجى إدخال كلمة مرور الحذف للمتابعة.');
      return;
    }
    if (!verifyOrderDeletionPassword(deletePasswordInput)) {
      setDeletePasswordError('كلمة المرور غير صحيحة.');
      return;
    }

    setIsDeletingOrders(true);
    setDeletePasswordError('');
    try {
      const count = await deleteOrdersBulkWithPassword(targetIds, deletePasswordInput);
      const idSet = new Set(targetIds);
      setOrders((prev) => prev.filter((o) => !idSet.has(o.id)));
      if (expandedOrderId && idSet.has(expandedOrderId)) {
        setExpandedOrderId(null);
      }
      recordAdminActivity(
        'حذف مجموعة طلبات',
        `${count} طلب`,
        actorName
      );
      onActivityLogged();
      setConfirmBulkDeleteOpen(false);
      setDeletePasswordInput('');
      onNotify(`تم حذف ${count} طلب بنجاح`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('كلمة مرور')) {
        setDeletePasswordError(msg);
      } else {
        refreshAllOrdersNow().then(setOrders).catch(() => {});
        const displayMsg = msg || 'تعذر حذف الطلبات المحددة من قاعدة البيانات.';
        setDeletePasswordError(displayMsg);
        onNotify(displayMsg, 'error');
      }
    } finally {
      setIsDeletingOrders(false);
    }
  }, [
    filteredOrders,
    deletePasswordInput,
    expandedOrderId,
    actorName,
    onActivityLogged,
    onNotify,
  ]);

  return {
    orders,
    setOrders,
    isRefreshing,
    handleRefreshOrders,
    filteredOrders,
    todayStats,
    queueCounts,
    queueFilter,
    setQueueFilter,
    paymentFilter,
    setPaymentFilter,
    showFilterPopover,
    setShowFilterPopover,
    searchQuery,
    setSearchQuery,
    expandedOrderId,
    setExpandedOrderId,
    actionLoadingId,
    soundMuted,
    setSoundMuted,
    rejectingOrder,
    setRejectingOrder,
    rejectReason,
    setRejectReason,
    editingOrder,
    setEditingOrder,
    editOrderItems,
    setEditOrderItems,
    editOrderDeliveryFee,
    setEditOrderDeliveryFee,
    editOrderDiscount,
    setEditOrderDiscount,
    editOrderNotes,
    setEditOrderNotes,
    isSavingOrderEdit,
    previewImage,
    setPreviewImage,
    acceptingOrderWithFee,
    setAcceptingOrderWithFee,
    acceptDeliveryFeeInput,
    setAcceptDeliveryFeeInput,
    acceptFeeNotesInput,
    setAcceptFeeNotesInput,
    isConfirmingOrderFee,
    deletingOrder,
    confirmBulkDeleteOpen,
    deletePasswordInput,
    deletePasswordError,
    isDeletingOrders,
    handleOpenDeleteSingleOrder,
    handleCloseDeleteSingleOrder,
    handleOpenDeleteBulkOrders,
    handleCloseDeleteBulkOrders,
    handleChangeDeletePassword,
    handleUpdateOrderStatus,
    handleUpdatePaymentStatus,
    handleOpenEditOrder,
    handleSaveOrderEdit,
    handleOpenAcceptWithFee,
    handleConfirmAcceptWithFee,
    handleExportOrdersExcel,
    handleConfirmDeleteSingleOrder,
    handleConfirmDeleteBulkOrders,
  };
}
