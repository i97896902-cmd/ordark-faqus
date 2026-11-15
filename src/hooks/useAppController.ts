import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Store, Order, Offer, OrderStatus, PaymentStatus } from '../types';
import { getStores, getInstantStores } from '../services/storeService';
import { getOffers, getInstantOffers } from '../services/offerService';
import {
  ORDER_UPDATED_EVENT,
  getOrderById,
  subscribeCustomerOrders,
} from '../services/orderService';
import {
  ORDER_STATUS_VISUAL_META,
  OrderNotificationItem,
  playOrderNotificationSound,
} from '../components/CustomerOrderNotificationCenter';

export function useAppController() {
  const { userProfile, matchedCourier, isAdmin, isCourier } = useAuth();

  const [stores, setStores] = useState<Store[]>(() => getInstantStores());
  const [offers, setOffers] = useState<Offer[]>(() => getInstantOffers());
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);

  const [currentPage, setCurrentPage] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('page') === 'courier_portal' || params.get('courierId')) {
        return 'courier_portal';
      }
      const requestedPage = params.get('page');
      if (requestedPage) return requestedPage;
    }
    return 'home';
  });

  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('courierId');
    }
    return null;
  });

  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [activeTrackingOrder, setActiveTrackingOrder] = useState<Order | null>(null);
  const [adminFocusedOrderId, setAdminFocusedOrderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [orderNotifications, setOrderNotifications] = useState<OrderNotificationItem[]>(
    []
  );
  const [activeToasts, setActiveToasts] = useState<OrderNotificationItem[]>([]);
  const [justUpdatedOrderId, setJustUpdatedOrderId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const prevOrderSnapshotsRef = useRef<
    Record<
      string,
      {
        status: OrderStatus;
        paymentStatus?: PaymentStatus;
        statusNotes?: string;
      }
    >
  >({});

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  const activeTrackingOrderIdRef = useRef<string | null>(
    activeTrackingOrder?.id || null
  );
  useEffect(() => {
    activeTrackingOrderIdRef.current = activeTrackingOrder?.id || null;
  }, [activeTrackingOrder?.id]);

  const lastRedirectedCourierIdRef = useRef<string | null>(null);
  const { addToCart, setIsCartDrawerOpen } = useCart();

  const triggerOrderStatusNotification = (
    updatedOrder: Order,
    prevSnap: {
      status: OrderStatus;
      paymentStatus?: PaymentStatus;
      statusNotes?: string;
    }
  ) => {
    const statusChanged = prevSnap.status !== updatedOrder.status;
    const paymentChanged =
      prevSnap.paymentStatus !== undefined &&
      prevSnap.paymentStatus !== updatedOrder.paymentStatus;
    const noteChanged =
      Boolean(updatedOrder.statusNotes) &&
      prevSnap.statusNotes !== updatedOrder.statusNotes;

    if (!statusChanged && !paymentChanged && !noteChanged) return;

    const meta =
      ORDER_STATUS_VISUAL_META[updatedOrder.status] || ORDER_STATUS_VISUAL_META.new;

    let title = `${meta.label} (${updatedOrder.storeName})`;
    let message = meta.description;

    if (!statusChanged && paymentChanged) {
      title =
        updatedOrder.paymentStatus === 'paid'
          ? `تم تأكيد استلام الدفع بنجاح ✓ (${updatedOrder.orderNumber})`
          : updatedOrder.paymentStatus === 'rejected'
          ? `تنبيه بخصوص إثبات الدفع (${updatedOrder.orderNumber})`
          : `تحديث حالة الدفع (${updatedOrder.orderNumber})`;
      message =
        updatedOrder.paymentStatus === 'paid'
          ? 'راجعت الإدارة إشعار التحويل وتم اعتماد الدفع بالكامل لطلبك.'
          : 'يرجى فتح صفحة تتبع الطلب لمراجعة حالة الدفع.';
    } else if (!statusChanged && noteChanged) {
      title = `رسالة جديدة من الإدارة بخصوص طلبك (${updatedOrder.orderNumber})`;
      message = updatedOrder.statusNotes || meta.description;
    }

    const nowTime = new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newNotification: OrderNotificationItem = {
      id: `${updatedOrder.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.orderNumber,
      storeName: updatedOrder.storeName,
      previousStatus: statusChanged ? prevSnap.status : undefined,
      newStatus: updatedOrder.status,
      paymentStatus: updatedOrder.paymentStatus,
      title,
      message,
      adminNote: updatedOrder.statusNotes || updatedOrder.rejectionReason,
      timestamp: nowTime,
      createdAtMs: Date.now(),
      isRead: false,
      order: updatedOrder,
    };

    const isAlreadyViewingThisOrderTracking =
      currentPageRef.current === 'order_tracking' &&
      activeTrackingOrderIdRef.current === updatedOrder.id;

    if (soundEnabledRef.current && !isAlreadyViewingThisOrderTracking) {
      playOrderNotificationSound(updatedOrder.status);
    }

    setOrderNotifications((prev) => [newNotification, ...prev.slice(0, 24)]);
    setActiveToasts((prev) => [newNotification, ...prev.slice(0, 2)]);
    setJustUpdatedOrderId(updatedOrder.id);

    setTimeout(() => {
      setActiveToasts((prev) => prev.filter((t) => t.id !== newNotification.id));
    }, 9000);

    setTimeout(() => {
      setJustUpdatedOrderId((curr) => (curr === updatedOrder.id ? null : curr));
    }, 7000);
  };

  useEffect(() => {
    const uid = userProfile?.uid || 'guest';
    const unsub = subscribeCustomerOrders(
      uid,
      (ordersList) => {
        setCustomerOrders(ordersList);

        ordersList.forEach((ord) => {
          const prev = prevOrderSnapshotsRef.current[ord.id];
          if (prev) {
            triggerOrderStatusNotification(ord, prev);
          }
          prevOrderSnapshotsRef.current[ord.id] = {
            status: ord.status,
            paymentStatus: ord.paymentStatus,
            statusNotes: ord.statusNotes,
          };
        });
      },
      userProfile?.phoneNumber
    );

    const handleDirectOrderEvent = (e: Event) => {
      const custom = e as CustomEvent<Order>;
      const updated = custom.detail;
      if (!updated?.id) return;

      const prev = prevOrderSnapshotsRef.current[updated.id];
      if (prev) {
        triggerOrderStatusNotification(updated, prev);
      }
      prevOrderSnapshotsRef.current[updated.id] = {
        status: updated.status,
        paymentStatus: updated.paymentStatus,
        statusNotes: updated.statusNotes,
      };
    };

    window.addEventListener(ORDER_UPDATED_EVENT, handleDirectOrderEvent);
    return () => {
      unsub?.();
      window.removeEventListener(ORDER_UPDATED_EVENT, handleDirectOrderEvent);
    };
  }, [userProfile?.uid, userProfile?.phoneNumber]);

  useEffect(() => {
    const courierKey = matchedCourier?.id || (isCourier ? userProfile?.courierId || userProfile?.uid || 'courier' : null);
    if (courierKey && lastRedirectedCourierIdRef.current !== courierKey) {
      lastRedirectedCourierIdRef.current = courierKey;
      if (matchedCourier?.id || userProfile?.courierId) {
        setSelectedCourierId(matchedCourier?.id || userProfile?.courierId || null);
      }
      setCurrentPage('courier_portal');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (!courierKey) {
      lastRedirectedCourierIdRef.current = null;
    }
  }, [matchedCourier?.id, isCourier, userProfile?.courierId, userProfile?.uid]);

  const fetchAppCatalog = async () => {
    try {
      if (stores.length === 0) setCatalogLoading(true);
      const [fetchedStores, fetchedOffers] = await Promise.all([
        getStores(),
        getOffers(),
      ]);
      setStores(fetchedStores);
      setOffers(fetchedOffers);
    } catch (e) {
      console.warn('Error fetching initial catalog:', e);
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    fetchAppCatalog();
  }, []);

  useEffect(() => {
    if (!activeTrackingOrder?.id) return;
    const syncActiveOrder = async (e?: Event) => {
      const custom = e as CustomEvent<Order> | undefined;
      if (custom?.detail && custom.detail.id === activeTrackingOrder.id) {
        setActiveTrackingOrder(custom.detail);
        return;
      }
      const latest = await getOrderById(activeTrackingOrder.id, activeTrackingOrder);
      if (latest) {
        setActiveTrackingOrder(latest);
      }
    };
    window.addEventListener(ORDER_UPDATED_EVENT, syncActiveOrder);
    return () => {
      window.removeEventListener(ORDER_UPDATED_EVENT, syncActiveOrder);
    };
  }, [activeTrackingOrder?.id]);

  const handleSelectStore = (store: Store) => {
    setSelectedStore(store);
    setCurrentPage('store_detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToCheckout = () => {
    setCurrentPage('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderSuccess = (newOrder: Order) => {
    prevOrderSnapshotsRef.current[newOrder.id] = {
      status: newOrder.status,
      paymentStatus: newOrder.paymentStatus,
      statusNotes: newOrder.statusNotes,
    };
    setCustomerOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    setActiveTrackingOrder(newOrder);
    setAdminFocusedOrderId(newOrder.id);
    setCurrentPage('order_tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackOrderFromNotification = async (
    order: Order,
    notificationId?: string
  ) => {
    if (notificationId) {
      setOrderNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );
      setActiveToasts((prev) => prev.filter((t) => t.id !== notificationId));
    }
    const latest = (await getOrderById(order.id, order)) || order;
    setActiveTrackingOrder(latest);
    setCurrentPage('order_tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkAllNotificationsRead = () => {
    setOrderNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setJustUpdatedOrderId(null);
  };

  const unreadNotificationsCount = orderNotifications.filter((n) => !n.isRead).length;

  const handleReorder = (order: Order) => {
    order.items.forEach((item) => {
      const resolvedStoreId =
        item.storeId || order.storeId.split(',')[0] || order.storeId;
      const resolvedStoreName = item.storeName || order.storeName;

      const targetStore =
        stores.find((s) => s.id === resolvedStoreId) ||
        ({
          id: resolvedStoreId,
          name: resolvedStoreName,
          deliveryFee: 15,
          minOrder: 20,
          ownerId: order.storeOwnerId || '',
        } as Store);

      addToCart({
        product: {
          id: item.productId,
          storeId: resolvedStoreId,
          name: item.productName,
          description: '',
          price: item.unitPrice,
          category: 'وجبة سابقة',
          image: '/placeholders/restaurant.svg',
          isAvailable: true,
        },
        store: targetStore,
        quantity: item.quantity,
        customerNotes: item.customerNotes,
      });
    });

    setIsCartDrawerOpen(true);
  };

  return {
    isAdmin,
    stores,
    offers,
    catalogLoading,
    currentPage,
    setCurrentPage,
    selectedCourierId,
    setSelectedCourierId,
    selectedStore,
    activeTrackingOrder,
    setActiveTrackingOrder,
    adminFocusedOrderId,
    setAdminFocusedOrderId,
    searchQuery,
    setSearchQuery,
    isAuthModalOpen,
    setIsAuthModalOpen,
    customerOrders,
    orderNotifications,
    activeToasts,
    setActiveToasts,
    justUpdatedOrderId,
    soundEnabled,
    setSoundEnabled,
    unreadNotificationsCount,
    setIsCartDrawerOpen,
    fetchAppCatalog,
    handleSelectStore,
    handleProceedToCheckout,
    handleOrderSuccess,
    handleTrackOrderFromNotification,
    handleMarkAllNotificationsRead,
    handleReorder,
  };
}
