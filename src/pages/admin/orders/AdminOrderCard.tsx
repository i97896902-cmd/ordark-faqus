import React from 'react';
import {
  Phone,
  MessageCircle,
  Check,
  XCircle,
  ChevronDown,
  ChevronUp,
  Edit2,
  Eye,
  Bike,
  Banknote,
  KeyRound,
  Lock,
} from 'lucide-react';
import {
  Order,
  OrderStatus,
  PaymentStatus,
  DeliveryCourier,
} from '../../../types';
import { getOrderDeliveryPin, isOrderPrepaid } from '../../../services/orderService';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  formatPhoneForWhatsApp,
  getOrderWaitingMinutes,
} from '../adminConstants';

interface AdminOrderCardProps {
  ord: Order;
  couriers: DeliveryCourier[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  actionLoadingId: string | null;
  onAssignOrder: (ord: Order) => void;
  onRejectOrder: (val: { order: Order; mode: 'rejected' | 'cancelled' }) => void;
  onOpenEditOrder: (ord: Order) => void;
  onUpdateOrderStatus: (
    orderId: string,
    newStatus: OrderStatus,
    reason?: string,
    customSuccessMessage?: string
  ) => Promise<void>;
  onUpdatePaymentStatus: (
    orderId: string,
    newPaymentStatus: PaymentStatus,
    notes?: string
  ) => Promise<void>;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

export const AdminOrderCard: React.FC<AdminOrderCardProps> = ({
  ord,
  couriers,
  isExpanded,
  onToggleExpand,
  actionLoadingId,
  onAssignOrder,
  onRejectOrder,
  onOpenEditOrder,
  onUpdateOrderStatus,
  onUpdatePaymentStatus,
  onTrackOrderAsCustomer,
}) => {
  const waitingMins = getOrderWaitingMinutes(ord.createdAt);
  const pStatus = ord.paymentStatus || 'unpaid';
  const assignedCourier = couriers.find((c) => c.id === ord.courierId);
  const customerWa = formatPhoneForWhatsApp(ord.customerPhone);
  const courierWa = assignedCourier ? formatPhoneForWhatsApp(assignedCourier.phone) : '';
  const isBusy = actionLoadingId === ord.id;

  const renderPrimaryNextAction = () => {
    if (ord.status === 'new' || ord.status === 'under_review') {
      return (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onUpdateOrderStatus(ord.id, 'accepted', undefined, 'تم قبول الطلب')
            }
            className="min-h-11 px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>اقبل الطلب</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onAssignOrder(ord)}
            className="min-h-11 px-3.5 py-2 rounded-[8px] bg-brand-light hover:bg-sand/60 text-brand border border-brand text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Bike className="w-4 h-4 shrink-0" />
            <span>أسند لمندوب</span>
          </button>
        </div>
      );
    }

    if (ord.status === 'accepted') {
      return (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onAssignOrder(ord)}
            className="min-h-11 px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Bike className="w-4 h-4 shrink-0" />
            <span>أسند لمندوب</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onUpdateOrderStatus(
                ord.id,
                'preparing',
                undefined,
                `تم تحويل الطلب إلى «${ORDER_STATUS_LABELS.preparing}»`
              )
            }
            className="min-h-11 px-3.5 py-2 rounded-[8px] bg-paper hover:bg-sand/50 text-ink border border-sand text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>ابدأ التجهيز</span>
          </button>
        </div>
      );
    }

    if (ord.status === 'preparing') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onAssignOrder(ord)}
          className="min-h-11 px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Bike className="w-4 h-4 shrink-0" />
          <span>أسند لمندوب</span>
        </button>
      );
    }

    if (ord.status === 'out_for_delivery') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            onUpdateOrderStatus(
              ord.id,
              'delivered',
              undefined,
              'تم تسليم الطلب واعتماد الدفع'
            )
          }
          className="min-h-11 px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>سُلِّم</span>
        </button>
      );
    }

    return null;
  };

  return (
    <article className="bg-white rounded-[12px] border border-[#E5EAE7] overflow-hidden">
      <div className="p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-[13px] text-ink-muted">
                #{ord.orderNumber}
              </span>
              <span className="text-ink-muted">·</span>
              <h3 className="text-[16px] font-bold text-ink truncate">{ord.storeName}</h3>
              <span className="text-ink-muted">·</span>
              <span
                className={`text-[13px] font-bold ${
                  ord.status === 'delivered'
                    ? 'text-brand'
                    : ord.status === 'rejected' || ord.status === 'cancelled'
                    ? 'text-hibiscus'
                    : 'text-ink-secondary'
                }`}
              >
                {ORDER_STATUS_LABELS[ord.status]}
              </span>
            </div>

            <div className="text-[13px] text-ink-muted flex items-center gap-2 flex-wrap">
              <span>
                العميل: <strong className="text-ink">{ord.customerName}</strong>
              </span>
              <span>·</span>
              <span className="font-mono">
                {new Date(ord.createdAt).toLocaleTimeString('ar-EG', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {ord.status !== 'delivered' &&
                ord.status !== 'rejected' &&
                ord.status !== 'cancelled' && (
                  <>
                    <span>·</span>
                    <span>{waitingMins === 0 ? 'الآن' : `منذ ${waitingMins} د`}</span>
                  </>
                )}
            </div>
          </div>

          <div className="text-left shrink-0">
            <div className="text-[18px] font-bold text-brand font-mono tabular-nums">
              {ord.total} ج.م
            </div>
            <div className="text-[11px] text-ink-muted">كاش عند الاستلام</div>
          </div>
        </div>

        {assignedCourier && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-paper border border-sand text-[13px]">
            <div className="flex items-center gap-2 font-semibold text-ink">
              <Bike className="w-4 h-4 text-brand shrink-0" />
              <span>المندوب: {assignedCourier.name}</span>
              <span className="text-ink-muted">({assignedCourier.currentZone})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <a
                href={`tel:${assignedCourier.phone}`}
                aria-label={`اتصال بالمندوب ${assignedCourier.name}`}
                className="min-h-9 px-2.5 py-1 rounded-[8px] bg-surface border border-sand text-ink hover:border-brand text-[13px] font-bold inline-flex items-center gap-1"
              >
                <Phone className="w-3.5 h-3.5 text-brand" />
                <span>اتصال بالمندوب</span>
              </a>
              {courierWa && (
                <a
                  href={`https://wa.me/${courierWa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`واتساب المندوب ${assignedCourier.name}`}
                  className="min-h-9 px-2.5 py-1 rounded-[8px] bg-brand-light text-brand text-[13px] font-bold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>واتساب</span>
                </a>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sand">
          <div className="flex items-center gap-2 flex-wrap">
            {renderPrimaryNextAction()}

            {ord.status !== 'delivered' &&
              ord.status !== 'rejected' &&
              ord.status !== 'cancelled' && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onRejectOrder({
                      order: ord,
                      mode: ord.status === 'new' ? 'rejected' : 'cancelled',
                    })
                  }
                  className="min-h-11 px-3.5 py-2 rounded-[8px] bg-surface hover:bg-hibiscus-light text-hibiscus border border-sand hover:border-hibiscus text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{ord.status === 'new' ? 'رفض' : 'إلغاء'}</span>
                </button>
              )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <a
              href={`tel:${ord.customerPhone}`}
              aria-label={`اتصال بالعميل ${ord.customerName}`}
              className="min-h-11 px-3 py-2 rounded-[8px] bg-paper hover:bg-sand/50 text-ink border border-sand text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Phone className="w-4 h-4 text-brand shrink-0" />
              <span>اتصال</span>
            </a>

            {customerWa && (
              <a
                href={`https://wa.me/${customerWa}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`مراسلة العميل ${ord.customerName} عبر واتساب`}
                className="min-h-11 px-3 py-2 rounded-[8px] bg-brand-light hover:bg-brand text-brand hover:text-white border border-brand/30 text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>واتساب</span>
              </a>
            )}

            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'إخفاء تفاصيل الطلب' : 'عرض تفاصيل الطلب'}
              className="min-h-11 px-3.5 py-2 rounded-[8px] bg-paper hover:bg-sand/50 text-ink border border-sand text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>التفاصيل ({ord.items.length})</span>
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 sm:p-5 bg-paper border-t border-sand space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-surface p-4 rounded-[14px] border border-sand space-y-3">
              <div className="flex items-center justify-between border-b border-sand pb-2">
                <h4 className="text-[15px] font-bold text-ink">
                  الأصناف المطلوبة ({ord.items.length})
                </h4>
                <button
                  type="button"
                  onClick={() => onOpenEditOrder(ord)}
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-paper hover:bg-sand/50 text-ink border border-sand text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>تعديل الطلب</span>
                </button>
              </div>

              <div className="divide-y divide-sand text-[13px]">
                {ord.items.map((it, idx) => (
                  <div key={idx} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-brand font-mono">{it.quantity}× </span>
                      <span className="font-semibold text-ink">{it.productName}</span>
                      {it.selectedOptionsSummary && (
                        <div className="text-[13px] text-ink-muted">
                          ({it.selectedOptionsSummary})
                        </div>
                      )}
                      {it.customerNotes && (
                        <div className="text-[13px] text-warning">
                          ملاحظة: {it.customerNotes}
                        </div>
                      )}
                    </div>
                    <span className="font-bold text-ink font-mono shrink-0">
                      {it.totalPrice} ج.م
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-sand text-[13px] space-y-1">
                <div className="flex justify-between text-ink-muted">
                  <span>المجموع الفرعي:</span>
                  <span className="font-bold text-ink">{ord.subtotal} ج.م</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>رسوم التوصيل:</span>
                  <span className="font-bold text-ink">{ord.deliveryFee} ج.م</span>
                </div>
                {ord.discount > 0 && (
                  <div className="flex justify-between text-brand font-bold">
                    <span>الخصم:</span>
                    <span>-{ord.discount} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-ink pt-1 border-t border-sand text-[15px]">
                  <span>الإجمالي النهائي:</span>
                  <span className="text-brand">{ord.total} ج.م</span>
                </div>
              </div>
            </div>

            <div className="bg-surface p-4 rounded-[14px] border border-sand space-y-3 text-[13px]">
              <div className="flex items-center justify-between border-b border-sand pb-2">
                <h4 className="text-[15px] font-bold text-ink">العنوان والدفع</h4>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-paper border border-sand font-bold">
                  <KeyRound className="w-3.5 h-3.5 text-warning" />
                  <span>رمز الاستلام:</span>
                  <span className="font-mono" dir="ltr">
                    {getOrderDeliveryPin(ord)}
                  </span>
                  {isOrderPrepaid(ord) && <Lock className="w-3 h-3 text-warning" />}
                </div>
              </div>

              <div className="space-y-1.5">
                <div>
                  <span className="text-ink-muted">العنوان: </span>
                  <span className="font-semibold text-ink">
                    {typeof ord.deliveryAddress === 'string'
                      ? ord.deliveryAddress
                      : `${ord.deliveryAddress.city} - ${ord.deliveryAddress.district} - ${ord.deliveryAddress.street}`}
                  </span>
                </div>
                <div>
                  <span className="text-ink-muted">هاتف العميل: </span>
                  <span className="font-mono font-bold text-ink" dir="ltr">
                    {ord.customerPhone}
                  </span>
                </div>
                {ord.notes && (
                  <div className="p-2.5 rounded-[8px] bg-warning-light text-warning font-semibold">
                    ملاحظات العميل: {ord.notes}
                  </div>
                )}
                {ord.rejectionReason && (
                  <div className="p-2.5 rounded-[8px] bg-hibiscus-light text-hibiscus font-semibold">
                    سبب الرفض/الإلغاء: {ord.rejectionReason}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-sand space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted flex items-center gap-1">
                    <Banknote className="w-4 h-4 text-brand" />
                    <span>الدفع كاش عند الاستلام:</span>
                  </span>
                  <span className="font-bold text-ink">{PAYMENT_STATUS_LABELS[pStatus]}</span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={isBusy || pStatus === 'paid'}
                    onClick={() => onUpdatePaymentStatus(ord.id, 'paid')}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-brand-light text-brand border border-brand/40 font-bold cursor-pointer disabled:opacity-40"
                  >
                    اعتماد الدفع
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || pStatus === 'rejected'}
                    onClick={() => onUpdatePaymentStatus(ord.id, 'rejected')}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-hibiscus-light text-hibiscus border border-hibiscus/40 font-bold cursor-pointer disabled:opacity-40"
                  >
                    رفض إثبات الدفع
                  </button>
                  <button
                    type="button"
                    onClick={() => onAssignOrder(ord)}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-paper text-ink border border-sand font-bold cursor-pointer"
                  >
                    {ord.courierId ? 'تغيير المندوب' : 'إسناد لمندوب'}
                  </button>
                  {onTrackOrderAsCustomer && (
                    <button
                      type="button"
                      onClick={() => onTrackOrderAsCustomer(ord)}
                      className="min-h-9 px-3 py-1.5 rounded-[8px] bg-paper text-brand border border-sand font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>معاينة شاشة العميل</span>
                    </button>
                  )}
                </div>
              </div>

              {ord.statusHistory && ord.statusHistory.length > 0 && (
                <div className="pt-2 border-t border-sand space-y-1">
                  <div className="font-bold text-ink-muted">سجل الحالات:</div>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {ord.statusHistory.map((h, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-[13px] text-ink-muted"
                      >
                        <span>{ORDER_STATUS_LABELS[h.status]}</span>
                        <span className="font-mono">
                          {new Date(h.timestamp).toLocaleTimeString('ar-EG', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
