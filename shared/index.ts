export type UserRole = 'customer' | 'admin';

export type PaymentMethod = 'cash_on_delivery';
export type PaymentMethodType = PaymentMethod;

export type PaymentStatus =
  | 'unpaid'
  | 'under_review'
  | 'paid'
  | 'rejected'
  | 'refunded';

export type OrderStatus =
  | 'new'
  | 'under_review'
  | 'accepted'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export type StoreCategory =
  | 'restaurant'
  | 'cafe'
  | 'supermarket'
  | 'hypermarket'
  | 'bakery'
  | 'grocery'
  | 'pharmacy'
  | 'vegetables'
  | 'sweets'
  | 'other';

export type StoreStatus = 'active' | 'pending' | 'suspended';

export type DiscountType = 'percentage' | 'fixed' | 'free_delivery';

export const ORDER_LIMITS = {
  MAX_OPEN_ORDERS_PER_USER: 3,
  MAX_OPEN_ORDERS_PER_PHONE: 3,
  DEFAULT_MAX_ORDER_TOTAL_EGP: 5000,
  DEFAULT_DELIVERY_FEE_EGP: 15,
  STRIKES_THRESHOLD_FOR_REVIEW: 3,
  MAX_ITEMS_PER_ORDER: 30,
  MAX_QUANTITY_PER_ITEM: 50,
  MAX_REQUEST_BODY_BYTES: 16 * 1024, // 16 KB
  MAX_PIN_ATTEMPTS: 5,
  PIN_LOCKOUT_DURATION_MS: 15 * 60 * 1000, // 15 minutes
  FIRESTORE_LIST_LIMIT: 50,
} as const;

export const COMPLAINTS_CONTACT = {
  name: 'م. نجيب خليل',
  fullName: 'المهندس نجيب خليل',
  role: 'مسؤول الشكاوى وخدمة العملاء',
  phone: '01041267062',
  whatsappUrl: 'https://wa.me/201041267062',
  telHref: 'tel:01041267062',
} as const;

export const FAQOUS_DELIVERY_PROMO = {
  id: 'faqous-10egp-one-day',
  feeEgp: 10,
  // 1-day promo starting 2026-11-24 and active through 2026-11-25 23:59:59 Cairo time (UTC+2)
  startsAtIso: '2026-11-24T00:00:00.000+02:00',
  expiresAtIso: '2026-11-25T23:59:59.999+02:00',
  durationLabel: 'لمدة يوم واحد من النهارده',
  title: 'التوصيل 10 جنيه لأي مكان داخل فاقوس!',
  subtitle:
    'عرض خاص لمدة يوم واحد من النهارده — سعر توصيل موحد 10 ج.م لأي مكان داخل فاقوس يُطبّق تلقائياً بدون أكواد.',
} as const;

export function isFaqousDeliveryPromoActive(nowMs = Date.now()): boolean {
  const expiresMs = new Date(FAQOUS_DELIVERY_PROMO.expiresAtIso).getTime();
  return Number.isFinite(expiresMs) && nowMs <= expiresMs;
}

export function getEffectiveDeliveryFee(
  storeFee: number | undefined,
  adminGlobalFee?: number | null,
  nowMs = Date.now()
): number {
  if (
    adminGlobalFee !== undefined &&
    adminGlobalFee !== null &&
    Number.isFinite(Number(adminGlobalFee)) &&
    Number(adminGlobalFee) >= 0
  ) {
    return Number(adminGlobalFee);
  }
  if (isFaqousDeliveryPromoActive(nowMs)) {
    return FAQOUS_DELIVERY_PROMO.feeEgp;
  }
  const parsedStore = Number(storeFee);
  return Number.isFinite(parsedStore) && parsedStore >= 0
    ? parsedStore
    : ORDER_LIMITS.DEFAULT_DELIVERY_FEE_EGP;
}

export const OPEN_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  'new',
  'under_review',
  'accepted',
  'preparing',
  'out_for_delivery',
];

export const COLLECTIONS = {
  USERS: 'users',
  USERS_PRIVATE: 'users_private',
  ORDERS: 'orders',
  ORDERS_PRIVATE: 'orders_private',
  ORDER_IDEMPOTENCY: 'order_idempotency',
  STORES: 'stores',
  PRODUCTS: 'products',
  OFFERS: 'offers',
  DISCOUNTS: 'discounts',
  SETTINGS: 'settings',
  REVIEWS: 'reviews',
  WALLET_TRANSACTIONS: 'wallet_transactions',
  COUPON_REDEMPTIONS: 'coupon_redemptions',
  RATE_LIMITS: 'rate_limits',
  AUDIT_LOGS: 'audit_logs',
  COUNTERS: 'counters',
  PHONE_REGISTRY: 'phone_registry',
  CUSTOMER_PROFILES: 'customer_profiles',
  ANALYTICS: 'analytics',
} as const;

export const BANNER_LIMITS = {
  MAX_IMAGE_BYTES: 5 * 1024 * 1024, // 5 MB
  ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.webp', '.avif'] as const,
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const,
  MAX_BANNERS: 12,
} as const;

export const STORAGE_KEYS = {
  CART_ITEMS: 'orderak_cart_items',
  LEGACY_CART_ITEMS: 'lumere_cart_items',
  FAVORITE_STORES: 'orderak_favorite_stores_v1',
  SESSION_PIN_PREFIX: 'orderak_pin_session_',
  ADMIN_LAST_TAB: 'orderak_admin_last_tab_v1',
  ADMIN_ACTIVITY_LOG: 'orderak_admin_activity_log_v1',
  SELECTED_LOCATION: 'orderak_selected_location_v1',
} as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
  ORIGIN_BLOCKED: 'ORIGIN_BLOCKED',
  APP_CHECK_FAILED: 'APP_CHECK_FAILED',
  MAX_OPEN_ORDERS_REACHED: 'MAX_OPEN_ORDERS_REACHED',
  ORDER_TOTAL_EXCEEDS_MAX: 'ORDER_TOTAL_EXCEEDS_MAX',
  ORDER_BELOW_MIN_ORDER: 'ORDER_BELOW_MIN_ORDER',
  PHONE_NOT_VERIFIED: 'PHONE_NOT_VERIFIED',
  PHONE_ALREADY_BOUND: 'PHONE_ALREADY_BOUND',
  COUPON_ALREADY_USED: 'COUPON_ALREADY_USED',
} as const;

export const EGYPT_PHONE_REGEX = /^01[0125][0-9]{8}$/;
export const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_-]{8,100}$/;

/**
 * Strips ASCII/Unicode control characters, trims whitespace, and enforces max length.
 */
export function sanitizeUserText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Masks an Egyptian or international phone number for safe logging (e.g. 010****5678).
 */
export function maskPhoneNumber(phone: unknown): string {
  if (typeof phone !== 'string') return '***';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '***';
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Converts Arabic-Indic and Persian numerals to standard ASCII digits (0-9).
 */
export function convertArabicAndPersianDigits(input: unknown): string {
  const str = String(input ?? '');
  let converted = '';
  for (const ch of str) {
    const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      converted += String(arIdx);
      continue;
    }
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      converted += String(faIdx);
      continue;
    }
    converted += ch;
  }
  return converted;
}

export * from './discounts.js';


