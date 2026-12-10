import { DeliveryCourier, Order } from '../types';

export interface ZoneCoord {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const DELIVERY_GEOFENCE_RADIUS_METERS = 250;
export const DISTRICT_FALLBACK_RADIUS_METERS = 450;

const ZONE_KEYWORDS: Array<{ id: string; keywords: string[] }> = [
  { id: 'doroos', keywords: ['الدروس', 'التحرير', 'ميدان التحرير', 'وسط المدينة'] },
  { id: 'mansheya', keywords: ['المنشية', 'المنشيه'] },
  { id: 'saha', keywords: ['الساحة', 'الساحه', 'وسط البلد'] },
  { id: 'balaseen', keywords: ['البلاسي', 'البلاسى', 'كفر البلاسي'] },
  { id: 'ahmed_helmy', keywords: ['أحمد حلمي', 'احمد حلمي', 'المحطة', 'المحطه'] },
  { id: 'adawy', keywords: ['العدوي', 'العدوى', 'كفر العدوي', 'الكافيهات'] },
  { id: 'mawkaf_masr', keywords: ['موقف مصر', 'المدخل الغربي'] },
];

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Infinity;
  }

  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistanceArabic(meters: number): string {
  if (!Number.isFinite(meters)) return 'غير محدد';
  if (meters < 1000) {
    return `${Math.max(1, Math.round(meters))} متر`;
  }
  const km = (meters / 1000).toFixed(1).replace('.', '٫');
  return `${km} كم`;
}

export function getOrderAddressText(order: Pick<Order, 'deliveryAddress'>): string {
  if (typeof order.deliveryAddress === 'string') {
    return order.deliveryAddress;
  }
  const parts = [
    order.deliveryAddress?.city,
    order.deliveryAddress?.district,
    order.deliveryAddress?.street,
    order.deliveryAddress?.building,
    order.deliveryAddress?.details,
  ].filter(Boolean);
  return parts.join(' - ') || 'فاقوس';
}

export function resolveOrderTargetCoordinates(
  order: Pick<Order, 'deliveryAddress' | 'deliveryCoordinates'>,
  zones: ZoneCoord[]
): {
  lat: number;
  lng: number;
  isExactGps: boolean;
  targetLabel: string;
} {
  const dc = order.deliveryCoordinates;
  if (
    dc &&
    dc.consentGranted === true &&
    Number.isFinite(dc.lat) &&
    Number.isFinite(dc.lng)
  ) {
    return {
      lat: dc.lat,
      lng: dc.lng,
      isExactGps: true,
      targetLabel: 'موقع العميل المحدد بدقة',
    };
  }

  const addr = getOrderAddressText(order);
  for (const rule of ZONE_KEYWORDS) {
    if (rule.keywords.some((kw) => addr.includes(kw))) {
      const matched = zones.find((z) => z.id === rule.id);
      if (matched) {
        return {
          lat: matched.latitude,
          lng: matched.longitude,
          isExactGps: false,
          targetLabel: matched.name,
        };
      }
    }
  }

  const fallback = zones[0] || {
    name: 'فاقوس - وسط البلد',
    latitude: 30.7328,
    longitude: 31.7981,
  };

  return {
    lat: fallback.latitude,
    lng: fallback.longitude,
    isExactGps: false,
    targetLabel: fallback.name,
  };
}

export interface DeliveryGeofenceEvaluation {
  withinRange: boolean;
  distanceMeters: number;
  maxRadiusMeters: number;
  targetLat: number;
  targetLng: number;
  isExactGps: boolean;
  targetLabel: string;
  statusMessageAr: string;
}

export function evaluateCourierDeliveryGeofence(
  courier: Pick<DeliveryCourier, 'latitude' | 'longitude' | 'isLiveGpsActive'> | null | undefined,
  order: Pick<Order, 'deliveryAddress' | 'deliveryCoordinates'>,
  zones: ZoneCoord[]
): DeliveryGeofenceEvaluation {
  const target = resolveOrderTargetCoordinates(order, zones);
  const maxRadiusMeters = target.isExactGps
    ? DELIVERY_GEOFENCE_RADIUS_METERS
    : DISTRICT_FALLBACK_RADIUS_METERS;

  if (
    !courier ||
    !Number.isFinite(courier.latitude) ||
    !Number.isFinite(courier.longitude)
  ) {
    return {
      withinRange: false,
      distanceMeters: Infinity,
      maxRadiusMeters,
      targetLat: target.lat,
      targetLng: target.lng,
      isExactGps: target.isExactGps,
      targetLabel: target.targetLabel,
      statusMessageAr: 'اضغط «تحديث موقعي الآن» للتأكد من وجودك عند عنوان العميل.',
    };
  }

  const distanceMeters = calculateDistanceMeters(
    courier.latitude,
    courier.longitude,
    target.lat,
    target.lng
  );
  const withinRange = distanceMeters <= maxRadiusMeters;

  const statusMessageAr = withinRange
    ? `أنت داخل نطاق العنوان (${formatDistanceArabic(distanceMeters)}) — يمكنك تسليم الطلب الآن`
    : `لازم تكون داخل نطاق العنوان (أقل من ${maxRadiusMeters} متر) عشان يتفعّل زر تم التسليم — المسافة الحالية: ${formatDistanceArabic(distanceMeters)}`;

  return {
    withinRange,
    distanceMeters,
    maxRadiusMeters,
    targetLat: target.lat,
    targetLng: target.lng,
    isExactGps: target.isExactGps,
    targetLabel: target.targetLabel,
    statusMessageAr,
  };
}

export interface CourierFinancialSummary {
  todayCount: number;
  todayEarnings: number;
  weekCount: number;
  weekEarnings: number;
  totalCount: number;
  totalCourierEarnings: number;
  totalCashCollected: number;
  settledCashAmount: number;
  cashInHand: number;
  appCommissionTotal: number;
  dueToApp: number;
}

export function computeCourierFinancials(
  completedOrders: Order[],
  courier?: Pick<
    DeliveryCourier,
    'settledCashAmount' | 'platformCommissionPercent' | 'completedDeliveriesCount' | 'totalEarnings'
  > | null,
  nowMs = Date.now()
): CourierFinancialSummary {
  const nowDate = new Date(nowMs);
  const startOfTodayMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const startOfWeekMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const commissionPct = Math.min(
    50,
    Math.max(0, Number(courier?.platformCommissionPercent ?? 20) || 0)
  );

  let todayCount = 0;
  let todayEarnings = 0;
  let weekCount = 0;
  let weekEarnings = 0;
  let totalCourierEarnings = 0;
  let totalCashCollected = 0;
  let appCommissionTotal = 0;

  for (const ord of completedOrders) {
    if (ord.status !== 'delivered') continue;
    const fee = Math.max(0, Number(ord.deliveryFee) || 0);
    const appCut = Math.round((fee * commissionPct) / 100);
    const driverNet = Math.max(0, fee - appCut);

    totalCourierEarnings += driverNet;
    appCommissionTotal += appCut;

    if (ord.paymentMethod === 'cash_on_delivery') {
      totalCashCollected += Math.max(0, Number(ord.total) || 0);
    }

    const ts = new Date(ord.updatedAt || ord.createdAt).getTime();
    if (!Number.isNaN(ts)) {
      if (ts >= startOfTodayMs) {
        todayCount += 1;
        todayEarnings += driverNet;
      }
      if (ts >= startOfWeekMs) {
        weekCount += 1;
        weekEarnings += driverNet;
      }
    }
  }

  const settledCashAmount = Math.max(0, Number(courier?.settledCashAmount) || 0);
  const cashInHand = Math.max(0, totalCashCollected - settledCashAmount);
  const dueToApp = Math.max(0, totalCashCollected - totalCourierEarnings - settledCashAmount);

  return {
    todayCount,
    todayEarnings,
    weekCount,
    weekEarnings,
    totalCount: completedOrders.length,
    totalCourierEarnings,
    totalCashCollected,
    settledCashAmount,
    cashInHand,
    appCommissionTotal,
    dueToApp,
  };
}
