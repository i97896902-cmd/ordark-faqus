import { useEffect, useRef, useState } from 'react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';
import {
  FAQOUS_ZONES,
  resolveFaqousZoneFromCoords,
  subscribeCouriers,
  updateCourierLocationAndStatus,
} from '../../services/courierService';
import { subscribeCourierOrders } from '../../services/orderService';
import { useAuth } from '../../context/AuthContext';

export function useCourierPortal(initialCourierId?: string | null) {
  const {
    isAdmin,
    isCourierLeader,
    matchedCourier,
    userProfile,
    currentUser,
    loginWithGoogle,
  } = useAuth();
  const [allCouriers, setAllCouriers] = useState<DeliveryCourier[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<string>(
    matchedCourier?.id || initialCourierId || ''
  );
  const [previewLockedCourierMode, setPreviewLockedCourierMode] = useState<boolean>(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isWatchingBrowserGps, setIsWatchingBrowserGps] = useState(false);
  const [isSimulatingMovement, setIsSimulatingMovement] = useState(false);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionLoadingOrderId, setActionLoadingOrderId] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});

  const watchIdRef = useRef<number | null>(null);
  const simStepRef = useRef<number>(0);

  // Only the Admin (المدير) and the appointed Courier Leader (القائد) can view all couriers' locations
  const canViewAllCouriersLocations = Boolean(isAdmin || isCourierLeader);

  useEffect(() => {
    if (matchedCourier && !canViewAllCouriersLocations) {
      setSelectedCourierId(matchedCourier.id);
    } else if (initialCourierId && canViewAllCouriersLocations) {
      setSelectedCourierId(initialCourierId);
    } else if (matchedCourier) {
      setSelectedCourierId(matchedCourier.id);
    }
  }, [matchedCourier?.id, initialCourierId, canViewAllCouriersLocations]);

  useEffect(() => {
    const unsubCouriers = subscribeCouriers((list) => {
      setAllCouriers(list);
      if (matchedCourier && !canViewAllCouriersLocations) {
        setSelectedCourierId(matchedCourier.id);
      } else if (canViewAllCouriersLocations) {
        const firstCourier = list[0];
        if (firstCourier && !list.some((c) => c.id === selectedCourierId)) {
          setSelectedCourierId(matchedCourier?.id || firstCourier.id);
        }
      }
    });

    const targetCourierId = matchedCourier?.id || selectedCourierId || userProfile?.courierId || '';
    const unsubOrders = subscribeCourierOrders(
      targetCourierId,
      canViewAllCouriersLocations,
      (courierOrders) => {
        setOrders(courierOrders);
      }
    );

    return () => {
      unsubCouriers();
      unsubOrders();
    };
  }, [selectedCourierId, matchedCourier?.id, userProfile?.courierId, canViewAllCouriersLocations]);

  const isLockedToSingleCourier =
    !canViewAllCouriersLocations || previewLockedCourierMode;

  const resolvedSelfCourier =
    (matchedCourier
      ? allCouriers.find((c) => c.id === matchedCourier.id) || matchedCourier
      : null) ||
    allCouriers.find(
      (c) =>
        (userProfile?.courierId && c.id === userProfile.courierId) ||
        (currentUser?.email &&
          c.email &&
          c.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()) ||
        (userProfile?.email &&
          c.email &&
          c.email.trim().toLowerCase() === userProfile.email.trim().toLowerCase())
    ) ||
    null;

  // Regular couriers NEVER receive other couriers' records or locations in state
  const couriers = isLockedToSingleCourier
    ? resolvedSelfCourier
      ? [resolvedSelfCourier]
      : []
    : allCouriers;

  const activeCourier =
    isLockedToSingleCourier
      ? resolvedSelfCourier
      : allCouriers.find((c) => c.id === selectedCourierId) ||
        resolvedSelfCourier ||
        allCouriers[0] ||
        null;

  const myActiveOrders = orders.filter(
    (o) =>
      o.courierId === activeCourier?.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled' &&
      o.status !== 'rejected'
  );

  const myCompletedOrders = orders.filter(
    (o) => o.courierId === activeCourier?.id && o.status === 'delivered'
  );

  const availableOrdersToClaim = orders.filter(
    (o) =>
      (!o.courierId || o.courierId === '') &&
      (o.status === 'accepted' || o.status === 'preparing')
  );

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleToggleRealGps = () => {
    if (!activeCourier) return;

    if (isWatchingBrowserGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsWatchingBrowserGps(false);
      setGpsStatusMessage('تم إيقاف البث المستمر من مستشعر GPS الجهاز.');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatusMessage(
        'متصفحك لا يدعم تحديد الموقع الجغرافي، يمكنك استخدام التحديد السريع لشوارع فاقوس أدناه.'
      );
      return;
    }

    setIsWatchingBrowserGps(true);
    setGpsStatusMessage('جاري الاتصال بأقمار GPS وبث موقعك مباشرة للوحة الإدارة...');

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 10);
        const speed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 25;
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
          myActiveOrders[0] || null
        );
        setGpsStatusMessage(
          `تم تحديث موقعك الفعلي بنجاح (${lat.toFixed(4)}, ${lng.toFixed(4)}) وإرساله للإدارة مباشرة ✓`
        );
      },
      (err) => {
        console.warn('Geolocation error:', err);
        setIsWatchingBrowserGps(false);
        setGpsStatusMessage(
          'تعذر الوصول لمستشعر GPS (تأكد من منح الإذن)، يمكنك تحديث موقعك بضغطة واحدة من شوارع فاقوس أو تشغيل المحاكي الحي.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      }
    );

    watchIdRef.current = id;
  };

  useEffect(() => {
    if (!isSimulatingMovement || !activeCourier) return;

    const interval = setInterval(() => {
      simStepRef.current = (simStepRef.current + 1) % FAQOUS_ZONES.length;
      const targetZone = FAQOUS_ZONES[simStepRef.current] ?? FAQOUS_ZONES[0];
      if (!targetZone) return;
      const jitterLat = (Math.random() - 0.5) * 0.0012;
      const jitterLng = (Math.random() - 0.5) * 0.0012;
      const nextLat = Number((targetZone.latitude + jitterLat).toFixed(5));
      const nextLng = Number((targetZone.longitude + jitterLng).toFixed(5));
      const nextSpeed = Math.floor(22 + Math.random() * 18);

      updateCourierLocationAndStatus(
        activeCourier.id,
        {
          latitude: nextLat,
          longitude: nextLng,
          currentZone: targetZone.name,
          speedKmh: nextSpeed,
          accuracyMeters: 5,
          isLiveGpsActive: true,
        },
        myActiveOrders[0] || null
      );
    }, 3000);

    return () => clearInterval(interval);
  }, [isSimulatingMovement, activeCourier?.id]);

  const handleSelectFaqousZone = async (zone: (typeof FAQOUS_ZONES)[number]) => {
    if (!activeCourier) return;
    await updateCourierLocationAndStatus(
      activeCourier.id,
      {
        latitude: zone.latitude,
        longitude: zone.longitude,
        currentZone: zone.name,
        speedKmh: 24,
        accuracyMeters: 6,
        isLiveGpsActive: true,
      },
      myActiveOrders[0] || null
    );
    setGpsStatusMessage(`تم تحديث موقعك الآن لدى الإدارة إلى: ${zone.name} ✓`);
  };

  const handleStatusChange = async (newStatus: CourierStatus) => {
    if (!activeCourier) return;
    await updateCourierLocationAndStatus(activeCourier.id, {
      status: newStatus,
      isLiveGpsActive: newStatus !== 'offline',
      speedKmh: newStatus === 'offline' ? 0 : activeCourier.speedKmh || 20,
    });
  };

  const handleCopyCourierPageLink = () => {
    if (!activeCourier) return;
    const url = `${window.location.origin}${window.location.pathname}?page=courier_portal&courierId=${activeCourier.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  return {
    isAdmin,
    isCourierLeader,
    canViewAllCouriersLocations,
    matchedCourier,
    userProfile,
    currentUser,
    loginWithGoogle,
    couriers,
    orders,
    setSelectedCourierId,
    previewLockedCourierMode,
    setPreviewLockedCourierMode,
    setOrders,
    isWatchingBrowserGps,
    isSimulatingMovement,
    setIsSimulatingMovement,
    gpsStatusMessage,
    setGpsStatusMessage,
    copiedLink,
    actionLoadingOrderId,
    setActionLoadingOrderId,
    googleAuthLoading,
    setGoogleAuthLoading,
    pinInputs,
    setPinInputs,
    pinErrors,
    setPinErrors,
    isLockedToSingleCourier,
    activeCourier,
    myActiveOrders,
    myCompletedOrders,
    availableOrdersToClaim,
    handleToggleRealGps,
    handleSelectFaqousZone,
    handleStatusChange,
    handleCopyCourierPageLink,
  };
}
