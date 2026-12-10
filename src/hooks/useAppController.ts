import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Store, Order, Offer, OrderStatus, PaymentStatus } from '../types';
import { getStores, getStoreById, getInstantStores } from '../services/storeService';
import { getOffers, getInstantOffers } from '../services/offerService';
import {
  ORDER_UPDATED_EVENT,
  getOrderById,
  subscribeCustomerOrders,
} from '../services/orderService';
import { INITIAL_PRODUCTS } from '../data/initialData';
import {
  ORDER_STATUS_VISUAL_META,
  OrderNotificationItem,
  playOrderNotificationSound,
} from '../components/CustomerOrderNotificationCenter';
import {
  AppRoute,
  buildRouteUrl,
  getPageDocumentTitle,
  isAppHistoryState,
  parseLocationToRoute,
  routesEqual,
  toHistoryState,
} from '../utils/navigation';

export interface NavigateOptions {
  store?: Store | null;
  storeId?: string | null;
  order?: Order | null;
  orderId?: string | null;
  courierId?: string | null;
  replace?: boolean;
  scrollTop?: boolean;
}

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { page: 'home' };
  }
  return parseLocationToRoute(window.location.pathname, window.location.search);
}

export function useAppController() {
  const { userProfile, matchedCourier, isAdmin, isCourier } = useAuth();

  const initialRouteRef = useRef<AppRoute | null>(null);
  if (!initialRouteRef.current) {
    initialRouteRef.current = getInitialRoute();
  }
  const initialRoute = initialRouteRef.current;

  const [stores, setStores] = useState<Store[]>(() => getInstantStores());
  const [offers, setOffers] = useState<Offer[]>(() => getInstantOffers());
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);

  const [currentPage, setCurrentPageState] = useState<string>(() => initialRoute.page);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(
    () => initialRoute.courierId || null
  );
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(
    () => initialRoute.storeId || null
  );
  const [selectedStore, setSelectedStore] = useState<Store | null>(() => {
    if (!initialRoute.storeId) return null;
    return getInstantStores().find((s) => s.id === initialRoute.storeId) || null;
  });
  const [storeRouteLoading, setStoreRouteLoading] = useState<boolean>(
    () =>
      initialRoute.page === 'store_detail' &&
      Boolean(initialRoute.storeId) &&
      !getInstantStores().some((s) => s.id === initialRoute.storeId)
  );

  const [activeTrackingOrderId, setActiveTrackingOrderId] = useState<string | null>(
    () => initialRoute.orderId || null
  );
  const [activeTrackingOrder, setActiveTrackingOrder] = useState<Order | null>(null);
  const [orderRouteLoading, setOrderRouteLoading] = useState<boolean>(
    () => initialRoute.page === 'order_tracking' && Boolean(initialRoute.orderId)
  );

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

  const storesRef = useRef(stores);
  useEffect(() => {
    storesRef.current = stores;
  }, [stores]);

  const customerOrdersRef = useRef(customerOrders);
  useEffect(() => {
    customerOrdersRef.current = customerOrders;
  }, [customerOrders]);

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  const selectedStoreIdRef = useRef(selectedStoreId);
  useEffect(() => {
    selectedStoreIdRef.current = selectedStoreId;
  }, [selectedStoreId]);

  const selectedCourierIdRef = useRef(selectedCourierId);
  useEffect(() => {
    selectedCourierIdRef.current = selectedCourierId;
  }, [selectedCourierId]);

  const activeTrackingOrderIdRef = useRef<string | null>(
    activeTrackingOrder?.id || activeTrackingOrderId || null
  );
  useEffect(() => {
    activeTrackingOrderIdRef.current =
      activeTrackingOrder?.id || activeTrackingOrderId || null;
  }, [activeTrackingOrder?.id, activeTrackingOrderId]);

  const lastRedirectedCourierIdRef = useRef<string | null>(null);
  const { addToCart, setIsCartDrawerOpen } = useCart();

  // Tag initial browser history entry via replaceState without pushing an extra entry
  // so Back from landing page returns cleanly to Google Search or previous site,
  // and cleanly normalize alias paths (e.g. /kitchen -> /categories, /special-request -> /custom-order).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const normalizedPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
    const canonicalPath =
      initialRoute.page !== 'not_found'
        ? buildRouteUrl(initialRoute)
        : normalizedPath;
    const targetPath =
      initialRoute.page !== 'not_found' && normalizedPath !== canonicalPath
        ? canonicalPath
        : window.location.pathname;
    const targetUrl =
      targetPath + window.location.search + window.location.hash;
    try {
      window.history.replaceState(toHistoryState(initialRoute), '', targetUrl);
    } catch {
      // Ignore History API restrictions in sandboxed environments
    }
  }, []);

  // Keep document.title synced with current route so Chrome Back/Forward history dropdown is clear
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = getPageDocumentTitle(
      {
        page: currentPage,
        storeId: selectedStoreId,
        orderId: activeTrackingOrder?.id || activeTrackingOrderId,
        courierId: selectedCourierId,
      },
      selectedStore?.arabicName || selectedStore?.name,
      activeTrackingOrder?.orderNumber
    );
  }, [
    currentPage,
    selectedStoreId,
    selectedStore?.arabicName,
    selectedStore?.name,
    activeTrackingOrder?.id,
    activeTrackingOrder?.orderNumber,
    activeTrackingOrderId,
    selectedCourierId,
  ]);

  const applyRouteState = useCallback(
    (route: AppRoute, explicitStore?: Store | null, explicitOrder?: Order | null) => {
      setCurrentPageState(route.page);

      if (route.page === 'store_detail') {
        const nextStoreId = explicitStore?.id || route.storeId || null;
        setSelectedStoreId(nextStoreId);
        if (explicitStore) {
          setSelectedStore(explicitStore);
          setStoreRouteLoading(false);
        } else if (nextStoreId) {
          const matched = storesRef.current.find((s) => s.id === nextStoreId) || null;
          setSelectedStore(matched);
          setStoreRouteLoading(!matched);
        } else {
          setSelectedStore(null);
          setStoreRouteLoading(false);
        }
      } else if (route.storeId) {
        setSelectedStoreId(route.storeId);
      }

      if (route.page === 'order_tracking') {
        const nextOrderId = explicitOrder?.id || route.orderId || null;
        setActiveTrackingOrderId(nextOrderId);
        if (explicitOrder) {
          setActiveTrackingOrder(explicitOrder);
          setOrderRouteLoading(false);
        } else if (nextOrderId) {
          const matchedOrder =
            customerOrdersRef.current.find((o) => o.id === nextOrderId) || null;
          setActiveTrackingOrder(matchedOrder);
          setOrderRouteLoading(!matchedOrder);
        } else {
          setActiveTrackingOrder(null);
          setOrderRouteLoading(false);
        }
      }

      if (route.page === 'courier_portal') {
        setSelectedCourierId(route.courierId || null);
      }
    },
    []
  );

  const navigateTo = useCallback(
    (nextPage: string, options?: NavigateOptions) => {
      const resolvedStore =
        options?.store !== undefined
          ? options.store
          : nextPage === 'store_detail'
          ? selectedStore
          : null;
      const resolvedStoreId =
        options?.storeId !== undefined
          ? options.storeId
          : nextPage === 'store_detail'
          ? resolvedStore?.id || selectedStoreIdRef.current
          : null;

      const resolvedOrder =
        options?.order !== undefined
          ? options.order
          : nextPage === 'order_tracking'
          ? activeTrackingOrder
          : null;
      const resolvedOrderId =
        options?.orderId !== undefined
          ? options.orderId
          : nextPage === 'order_tracking'
          ? resolvedOrder?.id || activeTrackingOrderIdRef.current
          : null;

      const resolvedCourierId =
        options?.courierId !== undefined
          ? options.courierId
          : nextPage === 'courier_portal'
          ? selectedCourierIdRef.current
          : null;

      const nextRoute: AppRoute = {
        page: nextPage,
        storeId: resolvedStoreId,
        orderId: resolvedOrderId,
        courierId: resolvedCourierId,
      };

      const currentRoute: AppRoute = {
        page: currentPageRef.current,
        storeId: currentPageRef.current === 'store_detail' ? selectedStoreIdRef.current : null,
        orderId:
          currentPageRef.current === 'order_tracking'
            ? activeTrackingOrderIdRef.current
            : null,
        courierId:
          currentPageRef.current === 'courier_portal'
            ? selectedCourierIdRef.current
            : null,
      };

      applyRouteState(nextRoute, resolvedStore, resolvedOrder);

      if (typeof window !== 'undefined') {
        const targetUrl = buildRouteUrl(nextRoute);
        const currentUrl = window.location.pathname + window.location.search;
        const isSameRoute = routesEqual(currentRoute, nextRoute) && currentUrl === targetUrl;

        try {
          if (options?.replace || isSameRoute) {
            window.history.replaceState(toHistoryState(nextRoute), '', targetUrl);
          } else {
            window.history.pushState(toHistoryState(nextRoute), '', targetUrl);
          }
        } catch {
          // Ignore History API restrictions in sandboxed environments
        }

        if (options?.scrollTop !== false) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    },
    [applyRouteState, selectedStore, activeTrackingOrder]
  );

  // Backwards-compatible setter so every existing setCurrentPage(...) call pushes to Browser History
  const setCurrentPage = useCallback(
    (nextPage: string) => {
      navigateTo(nextPage);
    },
    [navigateTo]
  );

  // Sync React state whenever the user clicks Chrome Back / Forward (desktop or mobile swipe-back)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = (event: PopStateEvent) => {
      const nextRoute = isAppHistoryState(event.state)
        ? {
            page: event.state.page,
            storeId: event.state.storeId ?? null,
            orderId: event.state.orderId ?? null,
            courierId: event.state.courierId ?? null,
          }
        : parseLocationToRoute(window.location.pathname, window.location.search);

      applyRouteState(nextRoute);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [applyRouteState]);

  // Hydrate selectedStore on direct link / browser refresh / popstate to /store/:storeId
  useEffect(() => {
    if (currentPage !== 'store_detail' || !selectedStoreId) {
      setStoreRouteLoading(false);
      return;
    }

    if (selectedStore?.id === selectedStoreId) {
      setStoreRouteLoading(false);
      return;
    }

    const fromLoaded = stores.find((s) => s.id === selectedStoreId);
    if (fromLoaded) {
      setSelectedStore(fromLoaded);
      setStoreRouteLoading(false);
      return;
    }

    let cancelled = false;
    setStoreRouteLoading(true);
    getStoreById(selectedStoreId)
      .then((fetched) => {
        if (cancelled) return;
        setSelectedStore(fetched);
      })
      .catch(() => {
        if (cancelled) return;
        setSelectedStore(null);
      })
      .finally(() => {
        if (!cancelled) setStoreRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentPage, selectedStoreId, selectedStore?.id, stores]);

  // Hydrate activeTrackingOrder on direct link / browser refresh / popstate to /track/:orderId
  useEffect(() => {
    if (currentPage !== 'order_tracking' || !activeTrackingOrderId) {
      setOrderRouteLoading(false);
      return;
    }

    if (activeTrackingOrder?.id === activeTrackingOrderId) {
      setOrderRouteLoading(false);
      return;
    }

    const fromOrders = customerOrders.find((o) => o.id === activeTrackingOrderId);
    if (fromOrders) {
      setActiveTrackingOrder(fromOrders);
      setOrderRouteLoading(false);
      return;
    }

    let cancelled = false;
    setOrderRouteLoading(true);
    getOrderById(activeTrackingOrderId)
      .then((fetched) => {
        if (cancelled) return;
        setActiveTrackingOrder(fetched);
      })
      .catch(() => {
        if (cancelled) return;
        setActiveTrackingOrder(null);
      })
      .finally(() => {
        if (!cancelled) setOrderRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentPage, activeTrackingOrderId, activeTrackingOrder?.id, customerOrders]);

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
    const courierKey =
      matchedCourier?.id ||
      (isCourier ? userProfile?.courierId || userProfile?.uid || 'courier' : null);
    if (courierKey && lastRedirectedCourierIdRef.current !== courierKey) {
      lastRedirectedCourierIdRef.current = courierKey;
      const targetCourierId = matchedCourier?.id || userProfile?.courierId || null;
      if (targetCourierId) {
        setSelectedCourierId(targetCourierId);
      }
      // Only auto-open courier portal when landing on home/profile; don't hijack deep links or push duplicate entries
      if (currentPageRef.current === 'home' || currentPageRef.current === 'profile') {
        navigateTo('courier_portal', { courierId: targetCourierId });
      }
    } else if (!courierKey) {
      lastRedirectedCourierIdRef.current = null;
    }
  }, [matchedCourier?.id, isCourier, userProfile?.courierId, userProfile?.uid, navigateTo]);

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

  const handleSelectStore = useCallback(
    (store: Store) => {
      navigateTo('store_detail', { store, storeId: store.id });
    },
    [navigateTo]
  );

  const handleProceedToCheckout = useCallback(() => {
    navigateTo('checkout');
  }, [navigateTo]);

  const handleOrderSuccess = useCallback(
    (newOrder: Order) => {
      prevOrderSnapshotsRef.current[newOrder.id] = {
        status: newOrder.status,
        paymentStatus: newOrder.paymentStatus,
        statusNotes: newOrder.statusNotes,
      };
      setCustomerOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
      setAdminFocusedOrderId(newOrder.id);
      navigateTo('order_tracking', { order: newOrder, orderId: newOrder.id });
    },
    [navigateTo]
  );

  const handleTrackOrderFromNotification = useCallback(
    async (order: Order, notificationId?: string) => {
      if (notificationId) {
        setOrderNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        );
        setActiveToasts((prev) => prev.filter((t) => t.id !== notificationId));
      }
      const latest = (await getOrderById(order.id, order)) || order;
      navigateTo('order_tracking', { order: latest, orderId: latest.id });
    },
    [navigateTo]
  );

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

      const catalogProduct = INITIAL_PRODUCTS.find((p) => p.id === item.productId);

      addToCart({
        product: {
          id: item.productId,
          storeId: resolvedStoreId,
          name: item.productName,
          description: catalogProduct?.description || '',
          price: item.unitPrice,
          category: catalogProduct?.category || 'وجبة سابقة',
          image: '',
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
    navigateTo,
    selectedCourierId,
    setSelectedCourierId,
    selectedStore,
    storeRouteLoading,
    activeTrackingOrder,
    orderRouteLoading,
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
