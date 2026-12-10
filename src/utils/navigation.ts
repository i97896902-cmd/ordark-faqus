import type React from 'react';

export interface AppRoute {
  page: string;
  storeId?: string | null;
  orderId?: string | null;
  courierId?: string | null;
}

export interface AppHistoryState extends AppRoute {
  __orderakRoute: true;
}

export const KNOWN_PAGES = new Set([
  'home',
  'store_detail',
  'checkout',
  'order_tracking',
  'profile',
  'favorites',
  'orders',
  'admin_dashboard',
  'courier_portal',
  'custom_order',
  'offers',
  'support',
  'join_partner',
  'about',
  'categories',
]);

const BASE_DOCUMENT_TITLE =
  'أوردرك فاقوس | توصيل المطاعم والسوبر ماركت في فاقوس والشرقية';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizePageAlias(rawPage: string): string {
  const key = rawPage.trim().toLowerCase();
  switch (key) {
    case 'kitchen':
    case 'kitchens':
    case 'restaurants':
    case 'food':
      return 'categories';
    case 'special-request':
    case 'special_request':
    case 'errand':
      return 'custom_order';
    default:
      return rawPage.trim();
  }
}

/**
 * Parses both clean URL paths (e.g. /store/store-doner-ali, /offers, /track/ord-1)
 * and legacy query-string routes (e.g. /?page=store_detail&storeId=..., /?page=offers)
 * so links from Google Search, bookmarks, sitemaps, and direct shares all hydrate cleanly.
 */
export function parseLocationToRoute(pathname: string, search: string): AppRoute {
  const params = new URLSearchParams(search || '');
  const queryPage = params.get('page')?.trim() || '';
  const queryStoreId = params.get('storeId')?.trim() || null;
  const queryOrderId = params.get('orderId')?.trim() || null;
  const queryCourierId = params.get('courierId')?.trim() || null;

  if (queryPage) {
    return {
      page: normalizePageAlias(queryPage),
      storeId: queryStoreId,
      orderId: queryOrderId,
      courierId: queryCourierId,
    };
  }

  if (queryCourierId) {
    return { page: 'courier_portal', courierId: queryCourierId };
  }

  if (queryStoreId) {
    return { page: 'store_detail', storeId: queryStoreId };
  }

  if (queryOrderId) {
    return { page: 'order_tracking', orderId: queryOrderId };
  }

  const normalizedPath = (pathname || '/').replace(/\/+$/, '') || '/';
  if (normalizedPath === '/' || normalizedPath === '/home' || normalizedPath === '/index.html') {
    return { page: 'home' };
  }

  const segments = normalizedPath
    .split('/')
    .filter(Boolean)
    .map((seg) => safeDecode(seg));

  const first = (segments[0] || '').toLowerCase();
  const second = segments[1] || null;

  switch (first) {
    case 'store':
    case 'store_detail':
      return second
        ? { page: 'store_detail', storeId: second }
        : { page: 'home' };
    case 'categories':
    case 'kitchen':
    case 'kitchens':
    case 'restaurants':
    case 'food':
      return { page: 'categories' };
    case 'offers':
      return { page: 'offers' };
    case 'about':
      return { page: 'about' };
    case 'checkout':
      return { page: 'checkout' };
    case 'track':
    case 'order-tracking':
    case 'order_tracking':
      return { page: 'order_tracking', orderId: second };
    case 'profile':
      return { page: 'profile' };
    case 'favorites':
      return { page: 'favorites' };
    case 'orders':
      return { page: 'orders' };
    case 'custom-order':
    case 'custom_order':
    case 'special-request':
    case 'special_request':
    case 'errand':
      return { page: 'custom_order' };
    case 'courier':
    case 'courier-portal':
    case 'courier_portal':
      return { page: 'courier_portal', courierId: second };
    case 'admin':
    case 'admin-dashboard':
    case 'admin_dashboard':
      return { page: 'admin_dashboard' };
    case 'support':
      return { page: 'support' };
    case 'join-partner':
    case 'join_partner':
      return { page: 'join_partner' };
    default:
      return { page: 'not_found' };
  }
}

/**
 * Serializes an internal AppRoute into a clean, canonical, shareable URL path.
 */
export function buildRouteUrl(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'store_detail':
      return route.storeId
        ? `/store/${encodeURIComponent(route.storeId)}`
        : '/';
    case 'categories':
      return '/categories';
    case 'offers':
      return '/offers';
    case 'about':
      return '/about';
    case 'checkout':
      return '/checkout';
    case 'order_tracking':
      return route.orderId
        ? `/track/${encodeURIComponent(route.orderId)}`
        : '/track';
    case 'profile':
      return '/profile';
    case 'favorites':
      return '/favorites';
    case 'orders':
      return '/orders';
    case 'custom_order':
      return '/custom-order';
    case 'courier_portal':
      return route.courierId
        ? `/courier/${encodeURIComponent(route.courierId)}`
        : '/courier';
    case 'admin_dashboard':
      return '/admin';
    case 'support':
      return '/support';
    case 'join_partner':
      return '/join-partner';
    default:
      return '/';
  }
}

export function toHistoryState(route: AppRoute): AppHistoryState {
  return {
    __orderakRoute: true,
    page: route.page,
    storeId: route.storeId ?? null,
    orderId: route.orderId ?? null,
    courierId: route.courierId ?? null,
  };
}

export function isAppHistoryState(state: unknown): state is AppHistoryState {
  return (
    Boolean(state) &&
    typeof state === 'object' &&
    (state as Record<string, unknown>).__orderakRoute === true &&
    typeof (state as Record<string, unknown>).page === 'string'
  );
}

export function routesEqual(a: AppRoute, b: AppRoute): boolean {
  return (
    a.page === b.page &&
    (a.storeId || null) === (b.storeId || null) &&
    (a.orderId || null) === (b.orderId || null) &&
    (a.courierId || null) === (b.courierId || null)
  );
}

/**
 * Returns true only for unmodified left-clicks so Ctrl+Click, Cmd+Click,
 * Shift+Click, and Middle-Click continue to open links in new tabs natively.
 */
export function isPlainLeftClick(event: React.MouseEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function getPageDocumentTitle(
  route: AppRoute,
  storeName?: string | null,
  orderNumber?: string | null
): string {
  switch (route.page) {
    case 'store_detail':
      return storeName ? `${storeName} | أوردرك فاقوس` : 'تفاصيل المتجر | أوردرك فاقوس';
    case 'categories':
      return 'تصفح الأقسام | أوردرك فاقوس';
    case 'offers':
      return 'العروض والخصومات | أوردرك فاقوس';
    case 'about':
      return 'من نحن | أوردرك فاقوس';
    case 'checkout':
      return 'إتمام الطلب | أوردرك فاقوس';
    case 'order_tracking':
      return orderNumber
        ? `تتبع الطلب ${orderNumber} | أوردرك فاقوس`
        : 'تتبع الطلب | أوردرك فاقوس';
    case 'profile':
      return 'حسابي | أوردرك فاقوس';
    case 'favorites':
      return 'المتاجر المفضلة | أوردرك فاقوس';
    case 'orders':
      return 'طلباتي | أوردرك فاقوس';
    case 'custom_order':
      return 'طلب خاص وتوصيل سريع | أوردرك فاقوس';
    case 'courier_portal':
      return 'بوابة الكابتن | أوردرك فاقوس';
    case 'admin_dashboard':
      return 'لوحة تحكم الإدارة | أوردرك فاقوس';
    case 'support':
      return 'المساعدة والدعم | أوردرك فاقوس';
    case 'join_partner':
      return 'انضم كشريك | أوردرك فاقوس';
    case 'home':
    default:
      return BASE_DOCUMENT_TITLE;
  }
}
