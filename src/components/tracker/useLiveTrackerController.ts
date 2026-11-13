import { useState, useEffect, useRef, useMemo } from 'react';
import { DeliveryCourier, Order } from '../../types';
import {
  subscribeSingleCourier,
  resolveFaqousZoneFromCoords,
  updateCourierLocationAndStatus,
} from '../../services/courierService';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export const FAQOUS_DELIVERY_ROUTE: LatLngPoint[] = [
  { lat: 30.7352, lng: 31.8015 },
  { lat: 30.7343, lng: 31.8002 },
  { lat: 30.7334, lng: 31.799 },
  { lat: 30.7328, lng: 31.7981 },
  { lat: 30.7318, lng: 31.7968 },
  { lat: 30.7308, lng: 31.7954 },
  { lat: 30.7301, lng: 31.7945 },
  { lat: 30.7295, lng: 31.7938 },
];

export function calculateDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function interpolateAlongRoute(
  route: LatLngPoint[],
  progressPercent: number
): LatLngPoint {
  const fallback: LatLngPoint = { lat: 30.7328, lng: 31.7981 };
  const first = route[0] ?? fallback;
  const last = route[route.length - 1] ?? fallback;
  if (route.length === 0) return fallback;
  if (progressPercent <= 0) return first;
  if (progressPercent >= 100) return last;

  const totalSegments = route.length - 1;
  const exactIndex = (progressPercent / 100) * totalSegments;
  const segIndex = Math.min(Math.floor(exactIndex), totalSegments - 1);
  const t = exactIndex - segIndex;

  const start = route[segIndex] ?? first;
  const end = route[segIndex + 1] ?? last;

  return {
    lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(6)),
    lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(6)),
  };
}

export function useLiveTrackerController(order: Order) {
  const storeLatLng: LatLngPoint = FAQOUS_DELIVERY_ROUTE[0] ?? {
    lat: 30.7352,
    lng: 31.8015,
  };
  const customerLatLng: LatLngPoint = FAQOUS_DELIVERY_ROUTE[
    FAQOUS_DELIVERY_ROUTE.length - 1
  ] ?? {
    lat: 30.7295,
    lng: 31.7938,
  };

  const [progress, setProgress] = useState<number>(() =>
    order.status === 'delivered'
      ? 100
      : order.status === 'out_for_delivery'
      ? 45
      : order.status === 'preparing'
      ? 15
      : 5
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveCourierDoc, setLiveCourierDoc] = useState<DeliveryCourier | null>(null);
  const [autoFollow, setAutoFollow] = useState(true);
  const [isSimulatingMove, setIsSimulatingMove] = useState<boolean>(
    order.status === 'out_for_delivery'
  );
  const [simulatedCoords, setSimulatedCoords] = useState<LatLngPoint | null>(null);
  const [fitBoundsTrigger, setFitBoundsTrigger] = useState(0);
  const [selectedInfoMarker, setSelectedInfoMarker] = useState<
    'courier' | 'store' | 'customer' | null
  >('courier');
  const [gpsPulseFlash, setGpsPulseFlash] = useState(false);

  const targetCourierId = order.courierId || 'courier-1';

  useEffect(() => {
    const unsub = subscribeSingleCourier(targetCourierId, (docData) => {
      if (docData) {
        setLiveCourierDoc(docData);
        setSimulatedCoords(null);
        setGpsPulseFlash(true);
        setTimeout(() => setGpsPulseFlash(false), 1800);
      }
    });

    const handleStorageSync = () => {
      try {
        const raw = localStorage.getItem('orderak_couriers_v1');
        if (!raw) return;
        const list = JSON.parse(raw) as DeliveryCourier[];
        const found = list.find((c) => c.id === targetCourierId);
        if (found) {
          setLiveCourierDoc(found);
          setSimulatedCoords(null);
          setGpsPulseFlash(true);
          setTimeout(() => setGpsPulseFlash(false), 1800);
        }
      } catch {
        // Ignore storage parse error
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      unsub();
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [targetCourierId]);

  useEffect(() => {
    if (order.status === 'delivered') {
      setProgress(100);
      setIsSimulatingMove(false);
      setSimulatedCoords(customerLatLng);
    } else if (order.status === 'out_for_delivery') {
      setIsSimulatingMove(true);
    }
  }, [order.status]);

  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    if (!isSimulatingMove || order.status === 'delivered') return;

    const interval = setInterval(() => {
      const next = progressRef.current >= 96 ? 20 : progressRef.current + 2;
      progressRef.current = next;
      setProgress(next);

      const nextCoords = interpolateAlongRoute(FAQOUS_DELIVERY_ROUTE, next);
      setSimulatedCoords(nextCoords);
      setGpsPulseFlash(true);
      setTimeout(() => setGpsPulseFlash(false), 900);

      if (next % 6 === 0) {
        const nextZone = resolveFaqousZoneFromCoords(nextCoords.lat, nextCoords.lng);
        updateCourierLocationAndStatus(
          targetCourierId,
          {
            latitude: nextCoords.lat,
            longitude: nextCoords.lng,
            currentZone: nextZone,
            speedKmh: 28 + (next % 9),
            isLiveGpsActive: true,
          },
          order
        ).catch(() => {});
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [isSimulatingMove, order.status, targetCourierId, order.id]);

  const activeCoordinates: LatLngPoint = useMemo(() => {
    if (order.status === 'delivered') {
      return customerLatLng;
    }
    if (simulatedCoords) {
      return simulatedCoords;
    }
    if (liveCourierDoc?.latitude && liveCourierDoc?.longitude) {
      return { lat: liveCourierDoc.latitude, lng: liveCourierDoc.longitude };
    }
    if (order.courierTrack?.latitude && order.courierTrack?.longitude) {
      return {
        lat: order.courierTrack.latitude,
        lng: order.courierTrack.longitude,
      };
    }
    return interpolateAlongRoute(FAQOUS_DELIVERY_ROUTE, progress);
  }, [
    order.status,
    simulatedCoords,
    liveCourierDoc?.latitude,
    liveCourierDoc?.longitude,
    order.courierTrack?.latitude,
    order.courierTrack?.longitude,
    progress,
  ]);

  const distanceRemainingKm = useMemo(
    () => calculateDistanceKm(activeCoordinates, customerLatLng),
    [activeCoordinates, customerLatLng]
  );

  const totalRouteDistanceKm = useMemo(
    () => Math.max(0.4, calculateDistanceKm(storeLatLng, customerLatLng)),
    [storeLatLng, customerLatLng]
  );

  const calculatedProgress = useMemo(() => {
    if (order.status === 'delivered') return 100;
    const ratio = Math.round(
      Math.max(5, Math.min(98, (1 - distanceRemainingKm / totalRouteDistanceKm) * 100))
    );
    return isSimulatingMove ? progress : ratio;
  }, [order.status, distanceRemainingKm, totalRouteDistanceKm, isSimulatingMove, progress]);

  const courier = {
    name:
      liveCourierDoc?.name ||
      order.courierTrack?.name ||
      order.courierName ||
      'كابتن محمود الشناوي',
    phone:
      liveCourierDoc?.phone ||
      order.courierTrack?.phone ||
      order.courierPhone ||
      '01034034220',
    vehicle:
      liveCourierDoc?.vehicleDescription ||
      order.courierTrack?.vehicle ||
      'موتوسيكل هوجان 250 أسود',
    plateNumber: liveCourierDoc?.plateNumber || 'ش ر ق 4512',
    speedKmh:
      order.status === 'delivered'
        ? 0
        : liveCourierDoc?.speedKmh ?? (isSimulatingMove ? 32 : 26),
    currentZone:
      resolveFaqousZoneFromCoords(activeCoordinates.lat, activeCoordinates.lng) ||
      liveCourierDoc?.currentZone ||
      order.courierTrack?.currentZone ||
      'شارع الدروس - ميدان التحرير',
    latitude: activeCoordinates.lat,
    longitude: activeCoordinates.lng,
    isLiveGps: liveCourierDoc?.isLiveGpsActive ?? order.courierTrack?.isLiveGps ?? true,
    lastUpdated:
      liveCourierDoc?.lastLocationUpdate ||
      order.courierTrack?.lastUpdated ||
      new Date().toISOString(),
  };

  const estimatedMinutes =
    order.status === 'delivered'
      ? 0
      : Math.max(2, Math.round((distanceRemainingKm / 0.42) * 2.2));

  const lastUpdateTimeFormatted = useMemo(() => {
    try {
      return new Date(courier.lastUpdated).toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return 'الآن';
    }
  }, [courier.lastUpdated, activeCoordinates.lat, activeCoordinates.lng]);

  return {
    storeLatLng,
    customerLatLng,
    soundEnabled,
    setSoundEnabled,
    autoFollow,
    setAutoFollow,
    isSimulatingMove,
    setIsSimulatingMove,
    fitBoundsTrigger,
    setFitBoundsTrigger,
    selectedInfoMarker,
    setSelectedInfoMarker,
    gpsPulseFlash,
    activeCoordinates,
    distanceRemainingKm,
    calculatedProgress,
    courier,
    estimatedMinutes,
    lastUpdateTimeFormatted,
  };
}
