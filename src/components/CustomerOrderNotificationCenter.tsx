import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  ChefHat,
  Bike,
  Clock,
  ShieldCheck,
  XCircle,
  Ban,
  ArrowLeft,
  X,
  Volume2,
  VolumeX,
  Sparkles,
  ExternalLink,
  CheckCheck,
  PackageCheck,
} from 'lucide-react';
import { Order, OrderStatus, PaymentStatus } from '../types';

export interface StatusVisualMeta {
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ElementType;
  badgeBg: string;
  iconBg: string;
  iconColor: string;
  ringColor: string;
  toastGradient: string;
  toastBorder: string;
  animationClass: string;
  stepPercent: number;
}

export const ORDER_STATUS_VISUAL_META: Record<OrderStatus, StatusVisualMeta> = {
  new: {
    label: 'تم إرسال الطلب',
    shortLabel: 'طلب جديد',
    description: 'وصل طلبك إلى المنصة وبانتظار المراجعة والاعتماد',
    icon: Clock,
    badgeBg: 'bg-warning-light text-warning border-sand',
    iconBg: 'bg-warning',
    iconColor: 'text-white',
    ringColor: 'ring-warning/20',
    toastGradient: 'from-warning via-amber-700 to-orange-700',
    toastBorder: 'border-sand',
    animationClass: 'animate-pulse',
    stepPercent: 16,
  },
  under_review: {
    label: 'قيد المراجعة والتدقيق',
    shortLabel: 'قيد المراجعة',
    description: 'تقوم الإدارة الآن بمراجعة تفاصيل طلبك وتأكيد التوفر',
    icon: ShieldCheck,
    badgeBg: 'bg-sky-100 text-sky-900 border-sky-300',
    iconBg: 'bg-sky-600',
    iconColor: 'text-white',
    ringColor: 'ring-sky-300',
    toastGradient: 'from-sky-600 via-blue-700 to-brand',
    toastBorder: 'border-sky-300',
    animationClass: 'animate-pulse',
    stepPercent: 33,
  },
  accepted: {
    label: 'تم قبول واعتماد الطلب',
    shortLabel: 'تم القبول',
    description: 'تم اعتماد طلبك رسمياً وإرساله للمتجر لبدء التحضير',
    icon: CheckCircle2,
    badgeBg: 'bg-blue-100 text-blue-900 border-blue-300',
    iconBg: 'bg-blue-600',
    iconColor: 'text-white',
    ringColor: 'ring-blue-300',
    toastGradient: 'from-blue-600 via-indigo-700 to-brand',
    toastBorder: 'border-blue-300',
    animationClass: 'animate-bounce',
    stepPercent: 50,
  },
  preparing: {
    label: 'جارٍ تحضير الطلب الآن',
    shortLabel: 'قيد التجهيز',
    description: 'المتجر يقوم الآن بتجهيز وتغليف طلبك بعناية',
    icon: ChefHat,
    badgeBg: 'bg-purple-100 text-purple-900 border-purple-300',
    iconBg: 'bg-purple-600',
    iconColor: 'text-white',
    ringColor: 'ring-purple-300',
    toastGradient: 'from-purple-600 via-fuchsia-700 to-brand',
    toastBorder: 'border-purple-300',
    animationClass: 'animate-bounce',
    stepPercent: 68,
  },
  out_for_delivery: {
    label: 'المندوب في الطريق إليك',
    shortLabel: 'خرج للتوصيل',
    description: 'استلم الكابتن طلبك وهو في طريقه إلى عنوانك الآن',
    icon: Bike,
    badgeBg: 'bg-brand-light text-brand border-brand',
    iconBg: 'bg-brand',
    iconColor: 'text-white',
    ringColor: 'ring-brand/20',
    toastGradient: 'from-brand-deep via-brand to-brand',
    toastBorder: 'border-brand',
    animationClass: 'animate-bounce',
    stepPercent: 85,
  },
  delivered: {
    label: 'تم توصيل الطلب بنجاح',
    shortLabel: 'تم التسليم',
    description: 'تم تسليم طلبك بنجاح! نتمنى لك تجربة رائعة مع أوردرك فاقوس',
    icon: PackageCheck,
    badgeBg: 'bg-brand-light text-brand border-brand',
    iconBg: 'bg-brand',
    iconColor: 'text-white',
    ringColor: 'ring-brand/20',
    toastGradient: 'from-brand-deep via-brand to-brand',
    toastBorder: 'border-sand',
    animationClass: 'animate-bounce',
    stepPercent: 100,
  },
  rejected: {
    label: 'تم رفض الطلب',
    shortLabel: 'مرفوض',
    description: 'نعتذر، تعذر قبول الطلب. يرجى مراجعة السبب أو التواصل مع الدعم',
    icon: XCircle,
    badgeBg: 'bg-hibiscus-light text-hibiscus border-hibiscus',
    iconBg: 'bg-hibiscus',
    iconColor: 'text-white',
    ringColor: 'ring-hibiscus/20',
    toastGradient: 'from-hibiscus via-red-700 to-hibiscus',
    toastBorder: 'border-hibiscus',
    animationClass: 'animate-pulse',
    stepPercent: 0,
  },
  cancelled: {
    label: 'تم إلغاء الطلب',
    shortLabel: 'ملغي',
    description: 'تم إلغاء هذا الطلب بناءً على طلبك أو من قبل الإدارة',
    icon: Ban,
    badgeBg: 'bg-paper text-ink border-sand',
    iconBg: 'bg-slate-600',
    iconColor: 'text-white',
    ringColor: 'ring-sand',
    toastGradient: 'from-paper via-slate-800 to-paper',
    toastBorder: 'border-sand',
    animationClass: '',
    stepPercent: 0,
  },
};

export interface OrderNotificationItem {
  id: string;
  orderId: string;
  orderNumber: string;
  storeName: string;
  previousStatus?: OrderStatus;
  newStatus: OrderStatus;
  paymentStatus?: PaymentStatus;
  title: string;
  message: string;
  adminNote?: string;
  timestamp: string;
  createdAtMs: number;
  isRead: boolean;
  order: Order;
}

export function playOrderNotificationSound(status: OrderStatus) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const createTone = (freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (status === 'rejected' || status === 'cancelled') {
      createTone(320, 0, 0.18, 'triangle', 0.15);
      createTone(240, 0.18, 0.28, 'triangle', 0.15);
    } else if (status === 'delivered') {
      createTone(523.25, 0, 0.14, 'sine', 0.15);
      createTone(659.25, 0.12, 0.14, 'sine', 0.15);
      createTone(783.99, 0.24, 0.16, 'sine', 0.16);
      createTone(1046.5, 0.38, 0.32, 'sine', 0.18);
    } else {
      createTone(587.33, 0, 0.14, 'sine', 0.14);
      createTone(880, 0.14, 0.26, 'sine', 0.16);
    }
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

interface GlobalOrderToastContainerProps {
  toasts: OrderNotificationItem[];
  onDismissToast: (id: string) => void;
  onTrackOrder: (order: Order, notificationId?: string) => void;
}

export const GlobalOrderToastContainer: React.FC<GlobalOrderToastContainerProps> = ({
  toasts,
  onDismissToast,
  onTrackOrder,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-6 end-3 start-3 sm:end-6 sm:right-auto sm:w-[420px] z-[95] flex flex-col gap-3 pointer-events-none"
      role="region"
      aria-label="إشعارات حالة الطلب الفورية"
    >
      {toasts.slice(0, 3).map((toast) => {
        const meta = ORDER_STATUS_VISUAL_META[toast.newStatus] || ORDER_STATUS_VISUAL_META.new;
        const prevMeta = toast.previousStatus
          ? ORDER_STATUS_VISUAL_META[toast.previousStatus]
          : undefined;
        const StatusIcon = meta.icon;

        return (
          <div
            key={toast.id}
            role="alert"
            aria-live="assertive"
            className={`pointer-events-auto relative overflow-hidden rounded-[14px] bg-gradient-to-l ${meta.toastGradient} text-white p-4 sm:p-5  border-2 ${meta.toastBorder} animate-in fade-in slide-in-from-bottom-5 duration-300`}
          >
            {/* Subtle glowing background orb */}
            <div className="absolute -top-10 -end-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none" />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                {/* Animated Status Icon Orb */}
                <div className="relative shrink-0 mt-0.5">
                  <span className="absolute inset-0 rounded-[14px] bg-white/40 animate-ping opacity-50" />
                  <div className="relative w-12 h-12 rounded-[14px] bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-inner">
                    <StatusIcon className={`w-6 h-6 text-amber-200 ${meta.animationClass}`} />
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0 flex-1">
                  {/* Top Badge & Order Number */}
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-warning-light text-ink shadow-2xs">
                      <BellRing className="w-3 h-3 animate-bounce" />
                      <span>تحديث فوري لحالة طلبك</span>
                    </span>
                    <span className="text-[13px] font-mono font-bold bg-black/25 px-2 py-0.5 rounded-lg text-amber-200">
                      {toast.orderNumber}
                    </span>
                    <span className="text-[13px] text-white/75 font-mono">{toast.timestamp}</span>
                  </div>

                  {/* Title */}
                  <h4 className="text-sm sm:text-base font-bold text-white leading-snug">
                    {toast.title}
                  </h4>

                  {/* Visual Status Transition Pill (Previous -> New) */}
                  {prevMeta && prevMeta.shortLabel !== meta.shortLabel && (
                    <div className="inline-flex items-center gap-1.5 text-[13px] font-bold bg-black/25 px-3 py-1 rounded-[8px] border border-white/15">
                      <span className="text-white/70 line-through">{prevMeta.shortLabel}</span>
                      <ArrowLeft className="w-3.5 h-3.5 text-warning animate-pulse" />
                      <span className="text-warning font-bold flex items-center gap-1">
                        <StatusIcon className="w-3.5 h-3.5" />
                        {meta.shortLabel}
                      </span>
                    </div>
                  )}

                  {/* Message */}
                  <p className="text-xs text-white/95 leading-relaxed">{toast.message}</p>

                  {/* Optional Admin Note */}
                  {toast.adminNote && (
                    <div className="p-2 rounded-[8px] bg-white/15 border border-white/20 text-[13px] text-amber-100">
                      <span className="font-bold">ملاحظة الإدارة: </span>
                      {toast.adminNote}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onTrackOrder(toast.order, toast.id)}
                      className="px-3.5 py-2 rounded-[8px] bg-white hover:bg-warning-light text-ink text-xs font-bold transition-all  flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-brand" />
                      <span>تتبع الطلب الآن</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissToast(toast.id)}
                      className="px-3 py-2 rounded-[8px] bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      إخفاء
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismissToast(toast.id)}
                className="p-1.5 rounded-[8px] bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0 cursor-pointer"
                aria-label="إغلاق الإشعار"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface LiveOrderStatusNavbarWidgetProps {
  activeOrders: Order[];
  notifications: OrderNotificationItem[];
  unreadCount: number;
  justUpdatedOrderId: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onTrackOrder: (order: Order, notificationId?: string) => void;
  onMarkAllRead: () => void;
  onViewAllOrders: () => void;
}

export const LiveOrderStatusNavbarWidget: React.FC<LiveOrderStatusNavbarWidgetProps> = ({
  activeOrders,
  notifications,
  unreadCount,
  justUpdatedOrderId,
  soundEnabled,
  onToggleSound,
  onTrackOrder,
  onMarkAllRead,
  onViewAllOrders,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Determine the primary order to showcase in the status icon
  const primaryActiveOrder =
    activeOrders.find((o) => o.id === justUpdatedOrderId) ||
    activeOrders.find(
      (o) =>
        o.status !== 'delivered' &&
        o.status !== 'cancelled' &&
        o.status !== 'rejected'
    ) ||
    activeOrders[0];

  if (!primaryActiveOrder && notifications.length === 0) {
    return null;
  }

  const currentMeta = primaryActiveOrder
    ? ORDER_STATUS_VISUAL_META[primaryActiveOrder.status] || ORDER_STATUS_VISUAL_META.new
    : ORDER_STATUS_VISUAL_META.new;
  const StatusIcon = currentMeta.icon;
  const isJustUpdated =
    Boolean(justUpdatedOrderId) || unreadCount > 0;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Prominent Visual Status Icon & Notification Trigger */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          if (!isOpen && unreadCount > 0) {
            onMarkAllRead();
          }
        }}
        className={`relative flex items-center gap-2 px-2.5 sm:px-3.5 py-2 rounded-[14px] border transition-all duration-300 cursor-pointer ${
          isJustUpdated
            ? 'bg-warning-light border-sand text-ink ring-4 ring-warning/20  scale-[1.02]'
            : primaryActiveOrder &&
              primaryActiveOrder.status !== 'delivered' &&
              primaryActiveOrder.status !== 'cancelled' &&
              primaryActiveOrder.status !== 'rejected'
            ? 'bg-brand-light hover:bg-brand-light border-brand text-brand shadow-2xs'
            : 'bg-paper hover:bg-paper border-sand text-ink'
        }`}
        title="حالة طلبك المباشرة والإشعارات"
      >
        {/* Animated Visual Status Icon */}
        <div className="relative flex items-center justify-center">
          {(isJustUpdated ||
            (primaryActiveOrder &&
              primaryActiveOrder.status !== 'delivered' &&
              primaryActiveOrder.status !== 'cancelled' &&
              primaryActiveOrder.status !== 'rejected')) && (
            <span
              className={`absolute -inset-1 rounded-[8px] ${currentMeta.iconBg} animate-ping opacity-35`}
            />
          )}
          <div
            className={`relative w-7 h-7 rounded-[8px] ${currentMeta.iconBg} ${currentMeta.iconColor} flex items-center justify-center shadow-2xs transition-transform duration-300`}
          >
            <StatusIcon className={`w-4 h-4 ${currentMeta.animationClass}`} />
          </div>
        </div>

        {/* Status Text (Visible on tablet/desktop & compact on mobile) */}
        {primaryActiveOrder && (
          <div className="text-start hidden xs:block">
            <div className="flex items-center gap-1">
              <span className="text-[13px] font-bold text-ink-muted leading-none">
                {primaryActiveOrder.orderNumber}
              </span>
              {isJustUpdated && (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-warning animate-ping" />
              )}
            </div>
            <div className="text-xs font-bold text-ink leading-tight mt-0.5">
              {currentMeta.shortLabel}
            </div>
          </div>
        )}

        {/* Unread Notification Counter Badge */}
        {unreadCount > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-hibiscus text-white text-[13px] font-bold flex items-center justify-center  animate-bounce">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="fixed sm:absolute end-3 start-3 sm:end-0 sm:right-auto top-16 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-[14px]  border border-sand overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Header */}
          <div className="p-4 bg-gradient-to-l from-paper via-brand to-paper text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[8px] bg-brand/20 border border-brand flex items-center justify-center text-warning">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold">إشعارات وتحديثات طلباتك</h3>
                <p className="text-[13px] text-paper/80">
                  تحديث مباشر لحظة بلحظة مع تنبيه صوتي
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleSound}
                title={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                className={`p-2 rounded-[8px] border text-xs transition-colors cursor-pointer ${
                  soundEnabled
                    ? 'bg-brand/20 border-brand text-paper'
                    : 'bg-white/10 border-white/15 text-ink-muted'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-[8px] bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Active Order Live Card */}
          {primaryActiveOrder && (
            <div className="p-3.5 bg-brand-light border-b border-brand">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[13px] font-bold text-brand flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand" />
                  <span>الطلب النشط حالياً ({primaryActiveOrder.orderNumber})</span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold border ${currentMeta.badgeBg}`}
                >
                  {currentMeta.shortLabel}
                </span>
              </div>

              {/* Visual Progress Bar */}
              {currentMeta.stepPercent > 0 && (
                <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-brand mb-2.5">
                  <div
                    className="h-full bg-gradient-to-l from-brand-deep to-brand-deep transition-all duration-700 rounded-full"
                    style={{ width: `${currentMeta.stepPercent}%` }}
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-ink font-bold truncate">
                  {primaryActiveOrder.storeName} • {primaryActiveOrder.total} ج.م
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onTrackOrder(primaryActiveOrder);
                    setIsOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-[8px] bg-brand hover:bg-brand text-white text-xs font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer shadow-2xs"
                >
                  <span>تتبع مباشر</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Notifications Feed */}
          <div className="max-h-72 overflow-y-auto divide-y divide-sand">
            {notifications.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <Bell className="w-8 h-8 text-ink-muted mx-auto" />
                <p className="text-xs font-bold text-ink">
                  لا توجد إشعارات جديدة حتى الآن
                </p>
                <p className="text-[13px] text-ink-muted">
                  سيظهر لك إشعار فوري وتنبيه صوتي بمجرد تحديث حالة طلبك من الإدارة أو الكابتن
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const itemMeta =
                  ORDER_STATUS_VISUAL_META[item.newStatus] || ORDER_STATUS_VISUAL_META.new;
                const ItemIcon = itemMeta.icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTrackOrder(item.order, item.id);
                      setIsOpen(false);
                    }}
                    className={`w-full p-3.5 text-start hover:bg-paper transition-colors flex items-start gap-3 cursor-pointer ${
                      !item.isRead ? 'bg-warning-light' : 'bg-white'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-[8px] ${itemMeta.iconBg} ${itemMeta.iconColor} flex items-center justify-center shrink-0 mt-0.5 shadow-2xs`}
                    >
                      <ItemIcon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink truncate">
                          {item.title}
                        </span>
                        <span className="text-[13px] font-mono text-ink-muted shrink-0">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="text-[13px] text-ink-muted line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[13px] font-mono font-bold text-brand bg-brand-light px-2 py-0.5 rounded-md">
                          {item.orderNumber}
                        </span>
                        <span className="text-[13px] font-bold text-brand flex items-center gap-0.5">
                          <span>فتح شاشة التتبع</span>
                          <ArrowLeft className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 bg-paper border-t border-sand flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onViewAllOrders();
                setIsOpen(false);
              }}
              className="text-xs font-bold text-brand hover:text-brand px-2 py-1 cursor-pointer"
            >
              عرض كل طلباتي ({activeOrders.length})
            </button>

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-[13px] font-bold text-ink-muted hover:text-ink flex items-center gap-1 px-2 py-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>تحديد الكل كمقروء</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
