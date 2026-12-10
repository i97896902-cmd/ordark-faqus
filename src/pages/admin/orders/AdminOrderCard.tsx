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
  MapPin,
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
  isOrderActive,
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
  onUnassignCourier?: (order: Order) => Promise<void>;
  onTrackOrderAsCustomer?: (order: Order) => void;
}

const COMPACT_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'طلب جديد',
  under_review: 'قيد المراجعة',
  accepted: 'مقبول',
  preparing: 'بيتحضّر',
  out_for_delivery: 'في الطريق',
  delivered: 'اتسلّم',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
};

function formatWaitLabel(minutes: number): string {
  if (minutes <= 0) return 'مستني دلوقتي';
  if (minutes === 1) return 'مستني من دقيقة';
  if (minutes === 2) return 'مستني من دقيقتين';
  if (minutes <= 10) return `مستني من ${minutes} دقائق`;
  return `مستني من ${minutes} دقيقة`;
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
  onUnassignCourier,
  onTrackOrderAsCustomer,
}) => {
  const waitingMins = getOrderWaitingMinutes(ord.createdAt);
  const pStatus = ord.paymentStatus || 'unpaid';
  const assignedCourier = couriers.find((c) => c.id === ord.courierId);
  const customerWa = formatPhoneForWhatsApp(ord.customerPhone);
  const courierWa = assignedCourier ? formatPhoneForWhatsApp(assignedCourier.phone) : '';
  const isBusy = actionLoadingId === ord.id;
  const active = isOrderActive(ord.status);
  const isUrgent = active && waitingMins >= 20;

  const customerInitial = (ord.customerName || 'ع').trim().charAt(0) || 'ع';
  const addressText =
    typeof ord.deliveryAddress === 'string'
      ? ord.deliveryAddress
      : `${ord.deliveryAddress.city} — ${ord.deliveryAddress.district}، ${ord.deliveryAddress.street}`;

  const itemsSummary = ord.items
    .map((it) => (it.quantity > 1 ? `${it.quantity}× ${it.productName}` : it.productName))
    .join(' · ');

  const paymentLabel =
    ord.paymentMethod === 'cash_on_delivery'
      ? 'يدفع كاش'
      : `دفع إلكتروني (${PAYMENT_STATUS_LABELS[pStatus]})`;

  const statusStripeClass =
    ord.status === 'delivered'
      ? 'border-s-[#0B6B4C]'
      : ord.status === 'rejected' || ord.status === 'cancelled' || isUrgent
      ? 'border-s-[#D93848]'
      : 'border-s-[#E59E1B]';

  const renderSinglePrimaryButton = () => {
    if (ord.status === 'new' || ord.status === 'under_review') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            onUpdateOrderStatus(ord.id, 'accepted', undefined, 'تم قبول الطلب')
          }
          className="min-h-[44px] w-full sm:w-auto sm:min-w-[144px] px-6 py-2.5 rounded-[12px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <span>اقبل الطلب</span>
        </button>
      );
    }

    if (ord.status === 'accepted' || ord.status === 'preparing') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onAssignOrder(ord)}
          className="min-h-[44px] w-full sm:w-auto sm:min-w-[144px] px-6 py-2.5 rounded-[12px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <span>ابعت مندوب</span>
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
          className="min-h-[44px] w-full sm:w-auto sm:min-w-[144px] px-6 py-2.5 rounded-[12px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <span>اتسلّم</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onToggleExpand}
        className="min-h-[44px] w-full sm:w-auto sm:min-w-[144px] px-5 py-2.5 rounded-[12px] bg-[#F3F5F4] hover:bg-[#E6EBE8] text-[#17231E] text-[14px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <span>{isExpanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}</span>
      </button>
    );
  };

  return (
    <article
      className={`bg-white rounded-[18px] border border-[#E6EBE8] border-s-4 ${statusStripeClass} shadow-[0_2px_10px_rgba(16,32,24,0.03)] overflow-hidden transition-shadow hover:shadow-[0_4px_16px_rgba(16,32,24,0.06)]`}
    >
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Right Side (RTL start): Avatar + Concise 4-line Summary */}
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-full bg-[#E8F5EF] text-[#0B6B4C] font-extrabold text-[17px] flex items-center justify-center shrink-0 mt-0.5">
            {customerInitial}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            {/* Line 1: Order number + Customer name · Store name */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[16px] sm:text-[17px] font-extrabold text-[#17231E]">
                <span className="font-mono tabular-nums" dir="ltr">
                  #{ord.orderNumber}
                </span>{' '}
                {ord.customerName}
              </span>
              <span className="text-[#9AA8A0]">•</span>
              <span className="text-[14px] font-medium text-[#5C6D65] truncate">
                {ord.storeName}
              </span>
            </div>

            {/* Line 2: Items summary */}
            <p className="text-[14px] text-[#394A42] font-medium truncate">
              {itemsSummary}
            </p>

            {/* Line 3: Address */}
            <div className="flex items-center gap-1.5 text-[13px] text-[#7B8B83]">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9AA8A0]" />
              <span className="truncate">{addressText}</span>
            </div>

            {/* Line 4: Wait time · Payment · Status + Expand details link */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {active && (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold ${
                    isUrgent
                      ? 'bg-[#FDF0F1] text-[#C82333]'
                      : 'bg-[#FEF6E6] text-[#B45309]'
                  }`}
                >
                  {formatWaitLabel(waitingMins)}
                </span>
              )}

              <span className="inline-flex items-center px-2.5 py-0.5 rounded-[8px] bg-[#F3F5F4] text-[#4A5A52] text-[12px] font-semibold">
                {paymentLabel}
              </span>

              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold ${
                  ord.status === 'out_for_delivery' || ord.status === 'delivered'
                    ? 'bg-[#E8F5EF] text-[#0B6B4C]'
                    : ord.status === 'rejected' || ord.status === 'cancelled'
                    ? 'bg-[#FDF0F1] text-[#C82333]'
                    : 'bg-[#F3F5F4] text-[#4A5A52]'
                }`}
              >
                {COMPACT_STATUS_LABELS[ord.status]}
              </span>

              {assignedCourier && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[8px] bg-[#E8F5EF]/70 text-[#0B6B4C] text-[12px] font-semibold">
                  <Bike className="w-3 h-3 shrink-0" />
                  <span>{assignedCourier.name}</span>
                </span>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? 'إخفاء تفاصيل الطلب' : 'عرض تفاصيل الطلب'}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] text-[12px] font-bold text-[#5C6D65] hover:text-[#0B6B4C] hover:bg-[#F3F5F4] transition-colors cursor-pointer"
              >
                <span>التفاصيل</span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Left Side (RTL end): Total Price + Single Prominent CTA Button */}
        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EFF2F0]">
          <div className="text-[20px] font-extrabold text-[#17231E] font-mono tabular-nums whitespace-nowrap">
            {Number(ord.total || 0).toLocaleString('en-US')}{' '}
            <span className="text-[14px] font-bold text-[#5C6D65]">ج.م</span>
          </div>

          <div className="w-[155px] sm:w-auto">{renderSinglePrimaryButton()}</div>
        </div>
      </div>

      {/* Expandable Operational Drawer (All Secondary Actions & Full Ticket Details) */}
      {isExpanded && (
        <div className="p-4 sm:p-5 bg-[#F8FAF9] border-t border-[#E6EBE8] space-y-4">
          {/* Quick Contact & Secondary Lifecycle Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6EBE8]">
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={`tel:${ord.customerPhone}`}
                aria-label={`اتصال بالعميل ${ord.customerName}`}
                className="min-h-9 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F3F5F4] text-[#17231E] border border-[#DDE3DC] text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#0B6B4C] shrink-0" />
                <span>اتصال بالعميل</span>
              </a>

              {customerWa && (
                <a
                  href={`https://wa.me/${customerWa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`مراسلة العميل ${ord.customerName} عبر واتساب`}
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#E8F5EF] hover:bg-[#0B6B4C] text-[#0B6B4C] hover:text-white border border-[#0B6B4C]/25 text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>واتساب العميل</span>
                </a>
              )}

              {assignedCourier && (
                <>
                  <a
                    href={`tel:${assignedCourier.phone}`}
                    aria-label={`اتصال بالمندوب ${assignedCourier.name}`}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-white border border-[#DDE3DC] text-[#17231E] hover:border-[#0B6B4C] text-[13px] font-bold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#0B6B4C]" />
                    <span>اتصال بالمندوب ({assignedCourier.name})</span>
                  </a>
                  {courierWa && (
                    <a
                      href={`https://wa.me/${courierWa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`واتساب المندوب ${assignedCourier.name}`}
                      className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#E8F5EF] text-[#0B6B4C] text-[13px] font-bold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واتساب المندوب</span>
                    </a>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {ord.status === 'accepted' && (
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
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F3F5F4] text-[#17231E] border border-[#DDE3DC] text-[13px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  ابدأ التجهيز
                </button>
              )}

              {(ord.status === 'new' || ord.status === 'under_review') && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onAssignOrder(ord)}
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#E8F5EF] hover:bg-[#D8EDE3] text-[#0B6B4C] border border-[#0B6B4C]/30 text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Bike className="w-3.5 h-3.5 shrink-0" />
                  <span>أسند لمندوب مباشرة</span>
                </button>
              )}

              {active && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onRejectOrder({
                      order: ord,
                      mode: ord.status === 'new' ? 'rejected' : 'cancelled',
                    })
                  }
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#FDF0F1] text-[#C82333] border border-[#DDE3DC] hover:border-[#C82333] text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{ord.status === 'new' ? 'رفض الطلب' : 'إلغاء الطلب'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Items & Totals */}
            <div className="bg-white p-4 rounded-[14px] border border-[#E6EBE8] space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFF2F0] pb-2">
                <h4 className="text-[15px] font-bold text-[#17231E]">
                  الأصناف المطلوبة ({ord.items.length})
                </h4>
                <button
                  type="button"
                  onClick={() => onOpenEditOrder(ord)}
                  className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#F3F5F4] hover:bg-[#E6EBE8] text-[#17231E] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>تعديل الطلب</span>
                </button>
              </div>

              <div className="divide-y divide-[#EFF2F0] text-[13px]">
                {ord.items.map((it, idx) => (
                  <div key={idx} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#0B6B4C] font-mono">
                        {it.quantity}×{' '}
                      </span>
                      <span className="font-semibold text-[#17231E]">{it.productName}</span>
                      {it.selectedOptionsSummary && (
                        <div className="text-[13px] text-[#5C6D65]">
                          ({it.selectedOptionsSummary})
                        </div>
                      )}
                      {it.customerNotes && (
                        <div className="text-[13px] text-[#B45309]">
                          ملاحظة: {it.customerNotes}
                        </div>
                      )}
                    </div>
                    <span className="font-bold text-[#17231E] font-mono tabular-nums shrink-0">
                      {it.totalPrice} ج.م
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#EFF2F0] text-[13px] space-y-1">
                <div className="flex justify-between text-[#5C6D65]">
                  <span>المجموع الفرعي:</span>
                  <span className="font-bold text-[#17231E] font-mono tabular-nums">
                    {ord.subtotal} ج.م
                  </span>
                </div>
                <div className="flex justify-between text-[#5C6D65]">
                  <span>رسوم التوصيل:</span>
                  <span className="font-bold text-[#17231E] font-mono tabular-nums">
                    {ord.deliveryFee} ج.م
                  </span>
                </div>
                {ord.discount > 0 && (
                  <div className="flex justify-between text-[#0B6B4C] font-bold">
                    <span>الخصم:</span>
                    <span className="font-mono tabular-nums">-{ord.discount} ج.م</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#17231E] pt-1 border-t border-[#EFF2F0] text-[15px]">
                  <span>الإجمالي النهائي:</span>
                  <span className="text-[#0B6B4C] font-mono tabular-nums">
                    {ord.total} ج.م
                  </span>
                </div>
              </div>
            </div>

            {/* Address, PIN & Payment Management */}
            <div className="bg-white p-4 rounded-[14px] border border-[#E6EBE8] space-y-3 text-[13px]">
              <div className="flex items-center justify-between border-b border-[#EFF2F0] pb-2">
                <h4 className="text-[15px] font-bold text-[#17231E]">العنوان والدفع</h4>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#F3F5F4] border border-[#E6EBE8] font-bold">
                  <KeyRound className="w-3.5 h-3.5 text-[#B45309]" />
                  <span>رمز الاستلام:</span>
                  <span className="font-mono" dir="ltr">
                    {getOrderDeliveryPin(ord)}
                  </span>
                  {isOrderPrepaid(ord) && <Lock className="w-3 h-3 text-[#B45309]" />}
                </div>
              </div>

              <div className="space-y-1.5">
                <div>
                  <span className="text-[#5C6D65]">العنوان: </span>
                  <span className="font-semibold text-[#17231E]">{addressText}</span>
                </div>
                <div>
                  <span className="text-[#5C6D65]">هاتف العميل: </span>
                  <span className="font-mono font-bold text-[#17231E]" dir="ltr">
                    {ord.customerPhone}
                  </span>
                </div>
                {ord.notes && (
                  <div className="p-2.5 rounded-[8px] bg-[#FEF6E6] text-[#B45309] font-semibold">
                    ملاحظات العميل: {ord.notes}
                  </div>
                )}
                {ord.rejectionReason && (
                  <div className="p-2.5 rounded-[8px] bg-[#FDF0F1] text-[#C82333] font-semibold">
                    سبب الرفض/الإلغاء: {ord.rejectionReason}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#EFF2F0] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#5C6D65] flex items-center gap-1">
                    <Banknote className="w-4 h-4 text-[#0B6B4C]" />
                    <span>حالة الدفع:</span>
                  </span>
                  <span className="font-bold text-[#17231E]">
                    {PAYMENT_STATUS_LABELS[pStatus]}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={isBusy || pStatus === 'paid'}
                    onClick={() => onUpdatePaymentStatus(ord.id, 'paid')}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#E8F5EF] text-[#0B6B4C] border border-[#0B6B4C]/30 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>اعتماد الدفع</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || pStatus === 'rejected'}
                    onClick={() => onUpdatePaymentStatus(ord.id, 'rejected')}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#FDF0F1] text-[#C82333] border border-[#C82333]/30 font-bold cursor-pointer disabled:opacity-40"
                  >
                    رفض إثبات الدفع
                  </button>
                  <button
                    type="button"
                    onClick={() => onAssignOrder(ord)}
                    className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#F3F5F4] text-[#17231E] border border-[#E6EBE8] font-bold cursor-pointer"
                  >
                    {ord.courierId ? 'تغيير المندوب' : 'إسناد لمندوب'}
                  </button>
                  {ord.courierId && active && onUnassignCourier && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUnassignCourier(ord)}
                      className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#FDF0F1] text-[#C82333] border border-[#C82333]/30 font-bold cursor-pointer disabled:opacity-40"
                    >
                      سحب الطلب من المندوب
                    </button>
                  )}
                  {onTrackOrderAsCustomer && (
                    <button
                      type="button"
                      onClick={() => onTrackOrderAsCustomer(ord)}
                      className="min-h-9 px-3 py-1.5 rounded-[8px] bg-[#F3F5F4] text-[#0B6B4C] border border-[#E6EBE8] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>معاينة شاشة العميل</span>
                    </button>
                  )}
                </div>
              </div>

              {ord.statusHistory && ord.statusHistory.length > 0 && (
                <div className="pt-2 border-t border-[#EFF2F0] space-y-1">
                  <div className="font-bold text-[#5C6D65]">سجل الحالات:</div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {ord.statusHistory.map((h, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-2 text-[13px] text-[#5C6D65]"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#17231E]">
                            {ORDER_STATUS_LABELS[h.status]}
                          </span>
                          {h.note && (
                            <span className="text-[#6C7C74]"> — {h.note}</span>
                          )}
                        </div>
                        <span className="font-mono shrink-0">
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
