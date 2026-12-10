import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeliveryCourier, CourierStatus, CourierDocuments, Order } from '../../types';
import {
  COURIER_SESSION_UPDATED_EVENT,
  FAQOUS_ZONES,
  assignCourierToOrder,
  clearCourierPhoneSession,
  completeOrderByCourier,
  getSavedCourierPhoneSession,
  loginCourierWithPhoneAndCode,
  recordCourierCashSettlement,
  rejectOrderByCourier,
  resolveFaqousZoneFromCoords,
  subscribeCouriers,
  updateCourierLocationAndStatus,
  updateCourierProfileAndSettings,
  type CourierPhoneSession,
} from '../../services/courierService';
import {
  playNewOrderAlertSound,
  subscribeCourierOrders,
} from '../../services/orderService';
import {
  calculateDistanceMeters,
  computeCourierFinancials,
  evaluateCourierDeliveryGeofence,
  resolveOrderTargetCoordinates,
} from '../../utils/geofence';
import { useAuth } from '../../context/AuthContext';

export type CourierTabKey = 'home' | 'order_details' | 'earnings' | 'profile';

export interface CourierNotificationBanner {
  id: string;
  orderNumber: string;
  storeName: string;
  total: number;
  kind: 'assigned' | 'available';
  createdAt: number;
}

export function useCourierPortal(initialCourierId?: string | null) {
  const {
    isAdmin,
    isCourierLeader,
    matchedCourier,
    userProfile,
    currentUser,
    loginWithGoogle,
    logout,
  } = useAuth();

  const [allCouriers, setAllCouriers] = useState<DeliveryCourier[]>([]);
  const [phoneSession, setPhoneSession] = useState<CourierPhoneSession | null>(() =>
    getSavedCourierPhoneSession()
  );
  const [selectedCourierId, setSelectedCourierId] = useState<string>(
    matchedCourier?.id || getSavedCourierPhoneSession()?.courierId || initialCourierId || ''
  );
  const [activeTab, setActiveTab] = useState<CourierTabKey>('home');
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isWatchingBrowserGps, setIsWatchingBrowserGps] = useState(false);
  const [locatingOnce, setLocatingOnce] = useState(false);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [actionLoadingOrderId, setActionLoadingOrderId] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});
  const [bannerAlert, setBannerAlert] = useState<CourierNotificationBanner | null>(null);
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [dismissedOrderIds, setDismissedOrderIds] = useState<Set<string>>(() => new Set());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Listen to phone+code session updates
  useEffect(() => {
    const syncSession = () => {
      const next = getSavedCourierPhoneSession();
      setPhoneSession(next);
      if (next?.courierId) {
        setSelectedCourierId(next.courierId);
      }
    };
    window.addEventListener(COURIER_SESSION_UPDATED_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(COURIER_SESSION_UPDATED_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const canViewAllCouriersLocations = Boolean(isAdmin || isCourierLeader);

  useEffect(() => {
    if (matchedCourier && !canViewAllCouriersLocations) {
      setSelectedCourierId(matchedCourier.id);
    } else if (phoneSession?.courierId && !canViewAllCouriersLocations) {
      setSelectedCourierId(phoneSession.courierId);
    } else if (initialCourierId && canViewAllCouriersLocations) {
      setSelectedCourierId(initialCourierId);
    } else if (matchedCourier) {
      setSelectedCourierId(matchedCourier.id);
    }
  }, [
    matchedCourier?.id,
    phoneSession?.courierId,
    initialCourierId,
    canViewAllCouriersLocations,
  ]);

  const resolvedSelfCourier = useMemo(() => {
    if (matchedCourier) {
      return allCouriers.find((c) => c.id === matchedCourier.id) || matchedCourier;
    }
    if (phoneSession?.courierId) {
      const bySessionId = allCouriers.find((c) => c.id === phoneSession.courierId);
      if (bySessionId) return bySessionId;
    }
    return (
      allCouriers.find(
        (c) =>
          (userProfile?.courierId && c.id === userProfile.courierId) ||
          (currentUser?.email &&
            c.email &&
            c.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()) ||
          (userProfile?.email &&
            c.email &&
            c.email.trim().toLowerCase() === userProfile.email.trim().toLowerCase())
      ) || null
    );
  }, [allCouriers, matchedCourier, phoneSession?.courierId, userProfile, currentUser]);

  const isLockedToSingleCourier = !canViewAllCouriersLocations;

  const couriers = useMemo(() => {
    if (isLockedToSingleCourier) {
      return resolvedSelfCourier ? [resolvedSelfCourier] : [];
    }
    return allCouriers;
  }, [isLockedToSingleCourier, resolvedSelfCourier, allCouriers]);

  const activeCourier = useMemo(() => {
    if (isLockedToSingleCourier) return resolvedSelfCourier;
    return (
      allCouriers.find((c) => c.id === selectedCourierId) ||
      resolvedSelfCourier ||
      allCouriers[0] ||
      null
    );
  }, [isLockedToSingleCourier, resolvedSelfCourier, allCouriers, selectedCourierId]);

  useEffect(() => {
    const unsubCouriers = subscribeCouriers((list) => {
      setAllCouriers(list);
      if (canViewAllCouriersLocations && list.length > 0 && !selectedCourierId) {
        setSelectedCourierId(matchedCourier?.id || list[0]!.id);
      }
    });
    return () => unsubCouriers();
  }, [canViewAllCouriersLocations, matchedCourier?.id, selectedCourierId]);

  useEffect(() => {
    const targetCourierId =
      activeCourier?.id || matchedCourier?.id || phoneSession?.courierId || '';
    const unsubOrders = subscribeCourierOrders(
      targetCourierId,
      canViewAllCouriersLocations,
      (courierOrders) => {
        setOrders(courierOrders);
      }
    );
    return () => unsubOrders();
  }, [
    activeCourier?.id,
    matchedCourier?.id,
    phoneSession?.courierId,
    canViewAllCouriersLocations,
  ]);

  const isOffline = activeCourier?.status === 'offline';

  const myActiveOrders = useMemo(() => {
    if (!activeCourier) return [];
    return orders.filter(
      (o) =>
        o.courierId === activeCourier.id &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled' &&
        o.status !== 'rejected'
    );
  }, [orders, activeCourier]);

  const myCompletedOrders = useMemo(() => {
    if (!activeCourier) return [];
    return orders
      .filter((o) => o.courierId === activeCourier.id && o.status === 'delivered')
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
  }, [orders, activeCourier]);

  const availableOrdersWithDistance = useMemo(() => {
    if (!activeCourier || isOffline) return [];

    return orders
      .filter((o) => {
        if (o.courierId && o.courierId !== '') return false;
        if (o.status !== 'accepted' && o.status !== 'preparing') return false;
        if (o.rejectedCourierIds?.includes(activeCourier.id)) return false;
        if (dismissedOrderIds.has(o.id)) return false;
        return true;
      })
      .map((order) => {
        const target = resolveOrderTargetCoordinates(order, FAQOUS_ZONES);
        const distanceMeters = calculateDistanceMeters(
          activeCourier.latitude,
          activeCourier.longitude,
          target.lat,
          target.lng
        );
        return { order, distanceMeters, targetLabel: target.targetLabel };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [orders, activeCourier, isOffline, dismissedOrderIds]);

  const availableOrdersToClaim = useMemo(
    () => availableOrdersWithDistance.map((x) => x.order),
    [availableOrdersWithDistance]
  );

  // Live notification detection when courier is online (not offline)
  useEffect(() => {
    if (!activeCourier) {
      knownOrderIdsRef.current = null;
      return;
    }

    const relevantIds = new Set<string>([
      ...myActiveOrders.map((o) => o.id),
      ...(isOffline ? [] : availableOrdersToClaim.map((o) => o.id)),
    ]);

    if (knownOrderIdsRef.current === null) {
      knownOrderIdsRef.current = relevantIds;
      return;
    }

    if (isOffline) {
      knownOrderIdsRef.current = relevantIds;
      return;
    }

    const newlyArrivedAssigned = myActiveOrders.find(
      (o) => !knownOrderIdsRef.current?.has(o.id)
    );
    const newlyArrivedAvailable = availableOrdersToClaim.find(
      (o) => !knownOrderIdsRef.current?.has(o.id)
    );
    const targetAlertOrder = newlyArrivedAssigned || newlyArrivedAvailable;

    if (targetAlertOrder) {
      if (activeCourier.notificationSoundEnabled !== false) {
        playNewOrderAlertSound();
      }
      setBannerAlert({
        id: targetAlertOrder.id,
        orderNumber: targetAlertOrder.orderNumber,
        storeName: targetAlertOrder.storeName,
        total: targetAlertOrder.total,
        kind: newlyArrivedAssigned ? 'assigned' : 'available',
        createdAt: Date.now(),
      });
    }

    knownOrderIdsRef.current = relevantIds;
  }, [activeCourier, isOffline, myActiveOrders, availableOrdersToClaim]);

  const focusedOrder = useMemo(() => {
    if (focusedOrderId) {
      const exact = myActiveOrders.find((o) => o.id === focusedOrderId);
      if (exact) return exact;
    }
    return myActiveOrders[0] || null;
  }, [focusedOrderId, myActiveOrders]);

  const financialSummary = useMemo(
    () => computeCourierFinancials(myCompletedOrders, activeCourier),
    [myCompletedOrders, activeCourier]
  );

  const activeOrderGeofence = useMemo(() => {
    if (!focusedOrder) return null;
    return evaluateCourierDeliveryGeofence(activeCourier, focusedOrder, FAQOUS_ZONES);
  }, [activeCourier, focusedOrder]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleLoginWithPhoneAndCode = async (phone: string, code: string) => {
    const logged = await loginCourierWithPhoneAndCode(phone, code);
    setSelectedCourierId(logged.id);
    setPhoneSession(getSavedCourierPhoneSession());
    setActiveTab('home');
    return logged;
  };

  const handleLogoutCourier = async () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsWatchingBrowserGps(false);
    clearCourierPhoneSession();
    setPhoneSession(null);
    knownOrderIdsRef.current = null;
    if (currentUser) {
      await logout().catch(() => {});
    }
  };

  const handleToggleRealGps = () => {
    if (!activeCourier) return;

    if (isWatchingBrowserGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsWatchingBrowserGps(false);
      setGpsStatusMessage('تم إيقاف البث المستمر للموقع.');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatusMessage('المتصفح لا يدعم تحديد الموقع حالياً — يمكنك اختيار منطقتك من البروفايل.');
      return;
    }

    setIsWatchingBrowserGps(true);
    setGpsStatusMessage('جاري تحديد موقعك المباشر...');

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 10);
        const speed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 20;
        const zoneName = resolveFaqousZoneFromCoords(lat, lng);

        updateCourierLocationAndStatus(
          activeCourier.id,
          {
            latitude: lat,
            longitude: lng,
            accuracyMeters: accuracy,
            speedKmh: speed,
            currentZone: zoneName,
            isLiveGpsActive: true,
          },
          focusedOrder || myActiveOrders[0] || null
        );
        setGpsStatusMessage(`تم تحديث موقعك بنجاح (${zoneName})`);
      },
      () => {
        setIsWatchingBrowserGps(false);
        setGpsStatusMessage('تعذر الوصول للموقع — تأكد من السماح للمتصفح بتحديد الموقع.');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      }
    );

    watchIdRef.current = id;
  };

  const handleCaptureCurrentLocationOnce = () => {
    if (!activeCourier) return;
    if (!('geolocation' in navigator)) {
      setGpsStatusMessage('المتصفح لا يدعم تحديد الموقع الجغرافي.');
      return;
    }

    setLocatingOnce(true);
    setGpsStatusMessage('جاري قياس موقعك الحالي...');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 10);
        const zoneName = resolveFaqousZoneFromCoords(lat, lng);

        await updateCourierLocationAndStatus(
          activeCourier.id,
          {
            latitude: lat,
            longitude: lng,
            accuracyMeters: accuracy,
            speedKmh: 0,
            currentZone: zoneName,
            isLiveGpsActive: true,
          },
          focusedOrder || myActiveOrders[0] || null
        );
        setLocatingOnce(false);
        setGpsStatusMessage(`تم تحديث موقعك: ${zoneName}`);
        showToast('تم تحديث موقعك بدقة');
      },
      () => {
        setLocatingOnce(false);
        setGpsStatusMessage('تأكد من تشغيل الموقع في هاتفك والسماح للمتصفح بالوصول إليه.');
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  };

  const handleSelectFaqousZone = async (zone: (typeof FAQOUS_ZONES)[number]) => {
    if (!activeCourier) return;
    await updateCourierLocationAndStatus(
      activeCourier.id,
      {
        latitude: zone.latitude,
        longitude: zone.longitude,
        currentZone: zone.name,
        speedKmh: 18,
        accuracyMeters: 8,
        isLiveGpsActive: true,
      },
      focusedOrder || myActiveOrders[0] || null
    );
    setGpsStatusMessage(`تم تحديد موقعك في: ${zone.name}`);
    showToast(`تم تحديث المنطقة إلى ${zone.name}`);
  };

  const handleStatusChange = async (newStatus: CourierStatus) => {
    if (!activeCourier) return;
    await updateCourierLocationAndStatus(activeCourier.id, {
      status: newStatus,
      isLiveGpsActive: newStatus !== 'offline',
      speedKmh: newStatus === 'offline' ? 0 : activeCourier.speedKmh || 18,
    });
    if (newStatus === 'offline') {
      setBannerAlert(null);
      showToast('تم التحويل إلى مش متاح — لن تصلك طلبات جديدة');
    } else if (newStatus === 'available') {
      showToast('أنت متاح الآن لاستلام الطلبات');
    }
  };

  const handleAcceptOrder = async (order: Order) => {
    if (!activeCourier) return;
    setActionLoadingOrderId(order.id);
    try {
      const updated = await assignCourierToOrder(order, activeCourier, true);
      if (updated) {
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === order.id);
          return exists ? prev.map((o) => (o.id === order.id ? updated : o)) : [updated, ...prev];
        });
        setFocusedOrderId(updated.id);
        setActiveTab('order_details');
        setBannerAlert(null);
        showToast('تم استلام الطلب بنجاح');
      }
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const handleConfirmRejectOrder = async (order: Order, reason: string) => {
    if (!activeCourier) return;
    setActionLoadingOrderId(order.id);
    try {
      const updated = await rejectOrderByCourier(order, activeCourier, reason);
      setDismissedOrderIds((prev) => new Set(prev).add(order.id));
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setRejectModalOrder(null);
      setBannerAlert((prev) => (prev?.id === order.id ? null : prev));
      if (focusedOrderId === order.id) {
        setFocusedOrderId(null);
        setActiveTab('home');
      }
      showToast('تم تسجيل رفض الطلب في سجل الطلب');
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const handleCompleteOrder = async (order: Order, pin: string) => {
    if (!activeCourier) return;
    const cleanPin = pin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinErrors((prev) => ({
        ...prev,
        [order.id]: 'من فضلك اكتب كود الاستلام المكون من ٤ أرقام',
      }));
      return;
    }

    const geofenceCheck = evaluateCourierDeliveryGeofence(activeCourier, order, FAQOUS_ZONES);
    if (!geofenceCheck.withinRange) {
      setPinErrors((prev) => ({
        ...prev,
        [order.id]: geofenceCheck.statusMessageAr,
      }));
      return;
    }

    setActionLoadingOrderId(order.id);
    try {
      const updated = await completeOrderByCourier(order, activeCourier, cleanPin);
      if (updated) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
        setFocusedOrderId(null);
        setActiveTab('home');
        showToast('تم تسليم الطلب بنجاح وإضافة الربح لحسابك');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'كود الاستلام غير صحيح — تأكد من العميل';
      setPinErrors((prev) => ({ ...prev, [order.id]: msg }));
    } finally {
      setActionLoadingOrderId(null);
    }
  };

  const handleSettleCash = async (amount: number, note?: string) => {
    if (!activeCourier) return;
    await recordCourierCashSettlement(
      activeCourier.id,
      amount,
      note || 'توريد كاش للإدارة',
      activeCourier.name
    );
    showToast('تم تسجيل توريد الكاش بنجاح');
  };

  const handleUpdateProfileAndSettings = async (updates: {
    name?: string;
    avatar?: string;
    vehicleType?: DeliveryCourier['vehicleType'];
    vehicleDescription?: string;
    plateNumber?: string;
    notificationSoundEnabled?: boolean;
    autoGpsEnabled?: boolean;
    documents?: CourierDocuments;
  }) => {
    if (!activeCourier) return;
    await updateCourierProfileAndSettings(activeCourier.id, updates);
    showToast('تم حفظ البيانات والإعدادات بنجاح');
  };

  const isAuthenticatedCourierOrAdmin = Boolean(
    isAdmin || matchedCourier || phoneSession?.courierId
  );

  return {
    isAdmin,
    isCourierLeader,
    canViewAllCouriersLocations,
    isAuthenticatedCourierOrAdmin,
    matchedCourier,
    phoneSession,
    userProfile,
    currentUser,
    loginWithGoogle,
    couriers,
    orders,
    setSelectedCourierId,
    activeTab,
    setActiveTab,
    focusedOrderId,
    setFocusedOrderId,
    focusedOrder,
    isOffline,
    isWatchingBrowserGps,
    locatingOnce,
    gpsStatusMessage,
    actionLoadingOrderId,
    googleAuthLoading,
    setGoogleAuthLoading,
    pinInputs,
    setPinInputs,
    pinErrors,
    setPinErrors,
    bannerAlert,
    setBannerAlert,
    rejectModalOrder,
    setRejectModalOrder,
    toastMessage,
    isLockedToSingleCourier,
    activeCourier,
    myActiveOrders,
    myCompletedOrders,
    availableOrdersWithDistance,
    availableOrdersToClaim,
    financialSummary,
    activeOrderGeofence,
    handleLoginWithPhoneAndCode,
    handleLogoutCourier,
    handleToggleRealGps,
    handleCaptureCurrentLocationOnce,
    handleSelectFaqousZone,
    handleStatusChange,
    handleAcceptOrder,
    handleConfirmRejectOrder,
    handleCompleteOrder,
    handleSettleCash,
    handleUpdateProfileAndSettings,
  };
}
