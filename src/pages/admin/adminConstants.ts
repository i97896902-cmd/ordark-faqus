import { OrderStatus, PaymentStatus, StoreCategory } from '../../types';

/**
 * Single Source of Truth for Order Status Labels across the entire Admin Console
 * (Filters, Badges, Action Buttons, Notifications, and Timelines)
 */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'جديد',
  under_review: 'قيد المراجعة',
  accepted: 'مقبول',
  preparing: 'قيد التجهيز',
  out_for_delivery: 'في الطريق',
  delivered: 'تم التسليم',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'غير مدفوع',
  under_review: 'قيد المراجعة',
  paid: 'مدفوع',
  rejected: 'مرفوض',
  refunded: 'مسترد',
};

export type AdminTabId =
  | 'orders'
  | 'customers'
  | 'catalog'
  | 'couriers'
  | 'offers'
  | 'reports'
  | 'settings';

export type OrderQueueFilter =
  | 'active'
  | 'all'
  | 'new'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'rejected_cancelled';

export const CATEGORY_OPTIONS: { id: StoreCategory; labelAr: string }[] = [
  { id: 'restaurant', labelAr: 'مطاعم وجبات' },
  { id: 'cafe', labelAr: 'كافيهات ومشروبات' },
  { id: 'supermarket', labelAr: 'سوبر ماركت وبقالة' },
  { id: 'bakery', labelAr: 'مخابز وحلويات' },
  { id: 'grocery', labelAr: 'عطارة وخضار' },
  { id: 'pharmacy', labelAr: 'صيدليات ومستلزمات' },
  { id: 'sweets', labelAr: 'حلويات وشوكولاتة' },
  { id: 'other', labelAr: 'أقسام أخرى' },
];

export function formatPhoneForWhatsApp(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return `2${digits}`;
  return `20${digits}`;
}

export function getOrderWaitingMinutes(createdAtIso: string): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (Number.isNaN(createdMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - createdMs) / 60000));
}

export function isOrderActive(status: OrderStatus): boolean {
  return (
    status === 'new' ||
    status === 'under_review' ||
    status === 'accepted' ||
    status === 'preparing' ||
    status === 'out_for_delivery'
  );
}

export interface AdminActivityEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export const LAST_TAB_SESSION_KEY = 'orderak_admin_last_tab_v1';

const ACTIVITY_STORAGE_KEY = 'orderak_admin_activity_log_v1';

export function getAdminActivityLog(): AdminActivityEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearAdminActivityLog(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACTIVITY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function recordAdminActivity(
  action: string,
  target: string,
  actor = 'مشغّل النظام'
): AdminActivityEntry[] {
  if (typeof window === 'undefined') return [];
  const entry: AdminActivityEntry = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    action,
    target,
    timestamp: new Date().toISOString(),
  };
  const next = [entry, ...getAdminActivityLog()].slice(0, 40);
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}
