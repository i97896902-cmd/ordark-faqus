import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  RotateCcw,
  Phone,
  XCircle,
  Volume2,
  VolumeX,
  ShieldCheck,
  Bike,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Order, OrderStatus } from '../types';
import {
  updateOrderStatus,
  subscribeSingleOrder,
} from '../services/orderService';
import { LiveCourierTracker } from '../components/LiveCourierTracker';
import { OrderStatusTimeline } from '../components/OrderStatusTimeline';
import { KitchenOrderTicket } from '../components/KitchenOrderTicket';
import { COMPLAINTS_CONTACT } from '../../shared';
import { useAuth } from '../context/AuthContext';

interface OrderTrackingPageProps {
  initialOrder: Order;
  onBackToHome: () => void;
  onReorder: (order: Order) => void;
  onSwitchToAdminForOrder?: (order: Order) => void;
}

const PROGRESS_STEPS: { id: OrderStatus; label: string }[] = [
  { id: 'new', label: 'استلام الطلب' },
  { id: 'accepted', label: 'تأكيد المتجر' },
  { id: 'preparing', label: 'قيد التحضير' },
  { id: 'out_for_delivery', label: 'في الطريق' },
  { id: 'delivered', label: 'تم التوصيل' },
];

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  initialOrder,
  onBackToHome,
  onReorder,
  onSwitchToAdminForOrder,
}) => {
  const { isAdmin } = useAuth();
  const [order, setOrder] = useState<Order>(initialOrder);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>(
    'تم تأكيد الطلب'
  );
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    const unsub = subscribeSingleOrder(initialOrder.id, initialOrder, (updated) => {
      setOrder((prev) => {
        if (prev.status !== updated.status) {
          setStatusAnnouncement(`تحديث حالة الطلب: ${updated.statusNotes || updated.status}`);
          if (
            updated.status === 'delivered' &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            try {
              confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
            } catch {
              // ignore
            }
          }
        }
        return updated;
      });
    });
    return () => unsub();
  }, [initialOrder]);

  const currentStepIndex = (() => {
    if (order.status === 'under_review') return 0;
    const idx = PROGRESS_STEPS.findIndex((s) => s.id === order.status);
    return idx >= 0 ? idx : 0;
  })();

  const canCustomerCancel =
    order.status === 'new' || order.status === 'under_review';

  const handleCancelOrder = async () => {
    if (!canCustomerCancel || cancelling) return;
    setCancelling(true);
    try {
      const updated = await updateOrderStatus(
        order.id,
        'cancelled',
        'تم إلغاء الطلب بناءً على رغبة العميل قبل البدء في التحضير'
      );
      if (updated) {
        setOrder(updated);
        setStatusAnnouncement('تم إلغاء الطلب');
      }
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="max-w-[1140px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-24 space-y-5">
      {/* Live Screen Reader Status Region */}
      <div role="status" aria-live="polite" className="sr-only">
        {statusAnnouncement}
      </div>

      {/* Top Navigation & Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-[8px] bg-white border border-sand text-[15px] font-semibold text-ink"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? 'كتم صوت تنبيهات الطلب' : 'تفعيل صوت تنبيهات الطلب'}
            aria-pressed={soundEnabled}
            className="min-w-[44px] min-h-[44px] px-3 rounded-[8px] bg-white border border-sand text-[13px] font-semibold text-ink flex items-center gap-1.5"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-brand" />
                <span className="hidden sm:inline">التنبيه الصوتي مفعّل</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-ink-muted" />
                <span className="hidden sm:inline">التنبيه الصوتي مكتوم</span>
              </>
            )}
          </button>

          {isAdmin && onSwitchToAdminForOrder && (
            <button
              type="button"
              onClick={() => onSwitchToAdminForOrder(order)}
              className="min-h-[44px] px-3.5 rounded-[8px] bg-brand-deep text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>إدارة الطلب في لوحة الأدمن</span>
            </button>
          )}
        </div>
      </div>

      <h1 className="font-display text-[26px] sm:text-[34px] text-ink">
        تتبع تذكرة طلبك
      </h1>

      {/* Horizontal Progress Steps (when not cancelled/rejected) */}
      {order.status !== 'cancelled' && order.status !== 'rejected' && (
        <section
          aria-label="مراحل تقدم الطلب"
          className="bg-white rounded-[14px] border border-sand p-4 sm:p-5"
        >
          <div className="grid grid-cols-5 gap-2">
            {PROGRESS_STEPS.map((step, idx) => {
              const isCompleted = idx <= currentStepIndex;
              const isCurrent = idx === currentStepIndex;
              return (
                <div key={step.id} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold border ${
                      isCompleted
                        ? 'bg-brand text-white border-brand'
                        : 'bg-paper text-ink-muted border-sand'
                    }`}
                  >
                    {idx < currentStepIndex ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span
                    className={`text-[13px] leading-tight ${
                      isCurrent
                        ? 'font-bold text-brand'
                        : isCompleted
                        ? 'font-semibold text-ink'
                        : 'text-ink-muted'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
          {order.statusNotes && (
            <div className="mt-4 pt-3 border-t border-sand flex items-center gap-2 text-[15px] text-ink font-medium">
              <Clock className="w-4 h-4 text-brand shrink-0" />
              <span>{order.statusNotes}</span>
            </div>
          )}
        </section>
      )}

      {/* Main Two-Column Layout: Kitchen Order Ticket + Live Map & Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Start Column: Signature Kitchen Order Ticket */}
        <div className="lg:col-span-5 space-y-4">
          <KitchenOrderTicket order={order} mode="tracking" />

          {/* Order Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onReorder(order)}
              className="flex-1 min-h-[44px] px-4 rounded-[8px] bg-white border border-sand text-ink font-semibold text-[15px] flex items-center justify-center gap-2 active:bg-paper"
            >
              <RotateCcw className="w-4 h-4 text-brand" />
              <span>إعادة طلب نفس التذكرة</span>
            </button>

            {canCustomerCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelOrder}
                className="min-h-[44px] px-4 rounded-[8px] bg-hibiscus-light border border-hibiscus/30 text-hibiscus font-semibold text-[15px] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>{cancelling ? 'جارٍ الإلغاء...' : 'إلغاء الطلب'}</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-[12px] border border-sand p-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="text-ink">
              <span className="font-bold">للشكاوى ({COMPLAINTS_CONTACT.name}): </span>
              <a
                href={COMPLAINTS_CONTACT.telHref}
                dir="ltr"
                className="font-mono font-bold text-brand hover:underline"
              >
                {COMPLAINTS_CONTACT.phone}
              </a>
            </div>
            <a
              href={`${COMPLAINTS_CONTACT.whatsappUrl}?text=${encodeURIComponent(
                `شكوى بخصوص الطلب رقم ${order.orderNumber}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="text-brand font-bold hover:underline"
            >
              واتساب الشكاوى
            </a>
          </div>
        </div>

        {/* End Column: Courier Contact, Live Map & Detailed Status Timeline */}
        <div className="lg:col-span-7 space-y-5">
          {order.courierName && (
            <section
              aria-label="بيانات الكابتن المكلف"
              className="bg-white rounded-[14px] border border-sand p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[15px] font-bold text-ink">
                    {order.courierName}
                  </div>
                  <div className="text-[13px] text-ink-muted">
                    {order.courierTrack?.currentZone || 'مندوب توصيل فاقوس'}
                  </div>
                </div>
              </div>

              {order.courierPhone && (
                <a
                  href={`tel:${order.courierPhone}`}
                  aria-label={`اتصال بالكابتن ${order.courierName}`}
                  className="min-h-[44px] px-4 rounded-[8px] bg-brand text-white text-[13px] font-semibold flex items-center gap-1.5"
                >
                  <Phone className="w-4 h-4" />
                  <span>اتصال بالكابتن</span>
                </a>
              )}
            </section>
          )}

          {/* Live Courier Radar / Map */}
          {(order.status === 'preparing' ||
            order.status === 'out_for_delivery' ||
            order.status === 'accepted') && <LiveCourierTracker order={order} />}

          {/* Detailed Status Timeline */}
          <OrderStatusTimeline order={order} />
        </div>
      </div>
    </div>
  );
};
