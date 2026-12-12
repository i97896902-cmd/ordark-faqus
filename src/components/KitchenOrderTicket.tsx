import React, { useState } from 'react';
import {
  KeyRound,
  Copy,
  Check,
  Store,
  MapPin,
  Phone,
  Clock,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { Order, OrderStatus } from '../types';
import { getOrderDeliveryPin, isOrderPrepaid } from '../services/orderService';
import { roundCurrencyEgp } from '../../shared';

const STATUS_STAMP_LABELS: Record<
  OrderStatus,
  { label: string; colorClass: string }
> = {
  new: { label: 'طلب جديد', colorClass: 'border-brand text-brand bg-brand-light' },
  under_review: {
    label: 'قيد المراجعة',
    colorClass: 'border-warning text-warning bg-warning-light',
  },
  accepted: {
    label: 'تم قبول الطلب',
    colorClass: 'border-brand text-brand bg-brand-light',
  },
  preparing: {
    label: 'قيد التحضير',
    colorClass: 'border-warning text-warning bg-warning-light',
  },
  out_for_delivery: {
    label: 'في الطريق إليك',
    colorClass: 'border-brand text-brand bg-brand-light',
  },
  delivered: {
    label: 'تم التوصيل',
    colorClass: 'border-brand text-white bg-brand',
  },
  rejected: {
    label: 'مرفوض',
    colorClass: 'border-hibiscus text-hibiscus bg-hibiscus-light',
  },
  cancelled: {
    label: 'ملغي',
    colorClass: 'border-sand text-ink-muted bg-paper',
  },
};

interface KitchenOrderTicketProps {
  order: Partial<Order> & {
    storeName: string;
    items: Order['items'];
    subtotal: number;
    deliveryFee: number;
    discount: number;
    total: number;
  };
  mode?: 'checkout' | 'tracking';
}

export const KitchenOrderTicket: React.FC<KitchenOrderTicketProps> = ({
  order,
  mode = 'tracking',
}) => {
  const [pinCopied, setPinCopied] = useState(false);

  const statusKey: OrderStatus = order.status || 'new';
  const stamp = STATUS_STAMP_LABELS[statusKey] || STATUS_STAMP_LABELS.new;
  const deliveryPin = getOrderDeliveryPin(order);
  const prepaid = isOrderPrepaid(order);

  const formattedTime = order.createdAt
    ? new Date(order.createdAt).toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'الآن';

  const handleCopyPin = () => {
    if (!deliveryPin || deliveryPin === '••••') return;
    navigator.clipboard?.writeText(deliveryPin).catch(() => {});
    setPinCopied(true);
    setTimeout(() => setPinCopied(false), 2000);
  };

  return (
    <section
      aria-label="تذكرة الطلب"
      className="ticket-surface ticket-sawtooth-top p-5 overflow-hidden animate-ticket-print"
    >
      {/* Ticket Header: Large Display Order Number + Status Stamp */}
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-sand">
        <div>
          <div className="text-[13px] font-semibold text-ink-muted">
            {mode === 'checkout' ? 'ملخص تذكرة المطبخ' : 'تذكرة طلب رقم'}
          </div>
          <div
            dir="ltr"
            className="font-display text-[26px] sm:text-[34px] text-ink leading-none mt-1 text-end"
          >
            {order.orderNumber || 'ORDK-NEW'}
          </div>
          <div className="flex items-center gap-2 text-[13px] text-ink-muted mt-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{formattedTime}</span>
          </div>
        </div>

        {/* Status Stamp */}
        <span
          className={`px-3 py-1 rounded-full border-2 text-[13px] font-bold tracking-wide shrink-0 ${stamp.colorClass}`}
        >
          {mode === 'checkout' ? 'بانتظار التأكيد' : stamp.label}
        </span>
      </div>

      {/* Store & Delivery Address */}
      <div className="py-3.5 space-y-2 border-b border-sand text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-ink-muted">
            <Store className="w-4 h-4 text-brand shrink-0" />
            <span>المتجر:</span>
          </span>
          <span className="font-bold text-ink text-[15px]">{order.storeName}</span>
        </div>

        {order.deliveryAddress && (
          <div className="flex items-start justify-between gap-2">
            <span className="flex items-center gap-1.5 text-ink-muted shrink-0">
              <MapPin className="w-4 h-4 text-brand shrink-0" />
              <span>التوصيل:</span>
            </span>
            <span className="font-medium text-ink text-end">
              {typeof order.deliveryAddress === 'string'
                ? order.deliveryAddress
                : `${order.deliveryAddress.district} - ${order.deliveryAddress.street}`}
            </span>
          </div>
        )}

        {order.customerPhone && (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-ink-muted">
              <Phone className="w-4 h-4 text-brand shrink-0" />
              <span>الهاتف:</span>
            </span>
            <span dir="ltr" className="font-mono font-semibold text-ink">
              {order.customerPhone}
            </span>
          </div>
        )}
      </div>

      {/* Itemized Order Lines */}
      <div className="py-3.5 space-y-2.5">
        <div className="text-[13px] font-semibold text-ink-muted">الأصناف المطلوبة</div>
        <ul className="space-y-2">
          {order.items.map((item, idx) => {
            const itemKey = item.productId || item.product?.id || `item-${idx}`;
            const itemName = item.productName || item.product?.name || 'صنف';
            const optionsText =
              item.selectedOptionsSummary ||
              (Array.isArray(item.selectedOptions) && item.selectedOptions.length > 0
                ? item.selectedOptions.map((o) => `${o.groupName}: ${o.itemName}`).join('، ')
                : '');
            const noteText = item.customerNotes || item.notes || '';

            const originalLineTotal =
              typeof item.originalUnitPrice === 'number' && item.originalUnitPrice > item.unitPrice
                ? roundCurrencyEgp(item.originalUnitPrice * item.quantity)
                : null;

            return (
              <li
                key={`${itemKey}-${idx}`}
                className="flex items-start justify-between gap-3 text-[15px] py-1 border-b border-sand/50 last:border-0"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-ink flex items-center gap-1.5 flex-wrap">
                    <span className="inline-block min-w-[26px] font-bold text-brand">
                      {item.quantity}×
                    </span>
                    <span>{itemName}</span>
                    {typeof item.discountPercent === 'number' && item.discountPercent > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-hibiscus text-white text-[11px] font-bold tabular-nums">
                        خصم {item.discountPercent}%
                      </span>
                    )}
                  </div>
                  {optionsText && (
                    <div className="text-[13px] text-ink-muted ps-6">{optionsText}</div>
                  )}
                  {noteText && (
                    <div className="text-[13px] text-ink-muted ps-6">
                      ملاحظة: {noteText}
                    </div>
                  )}
                </div>
                <div className="text-end shrink-0 tabular-nums">
                  <span className="font-bold text-ink block">{item.totalPrice} ج.م</span>
                  {originalLineTotal !== null && (
                    <span className="text-[12px] text-ink-muted line-through block">
                      {originalLineTotal} ج.م
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Totals Breakdown */}
      {(() => {
        const isFeeConfirmed =
          mode === 'tracking' && order.deliveryFeeSetByAdmin === true;
        const promoSavings =
          typeof order.promotionSavings === 'number' && order.promotionSavings > 0
            ? order.promotionSavings
            : 0;
        const originalSub =
          typeof order.originalSubtotal === 'number' && order.originalSubtotal > order.subtotal
            ? order.originalSubtotal
            : roundCurrencyEgp(order.subtotal + promoSavings);

        return (
          <div className="pt-3 border-t border-sand space-y-1.5 text-[15px]">
            {promoSavings > 0 && (
              <>
                <div className="flex items-center justify-between text-ink-muted text-[13px] tabular-nums">
                  <span>الأصناف قبل الخصم</span>
                  <span className="line-through">{originalSub} ج.م</span>
                </div>
                <div className="flex items-center justify-between text-hibiscus font-bold text-[13px] tabular-nums">
                  <span>توفير العروض والخصومات</span>
                  <span>-{promoSavings} ج.م</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between text-ink-muted text-[13px] tabular-nums">
              <span>{promoSavings > 0 ? 'صافي المنتجات بعد الخصم' : 'المجموع الفرعي'}</span>
              <span>{order.subtotal} ج.م</span>
            </div>
            <div className="flex items-center justify-between text-ink-muted text-[13px]">
              <span>رسوم التوصيل</span>
              {isFeeConfirmed ? (
                <span className="font-semibold text-ink">{order.deliveryFee} ج.م</span>
              ) : (
                <span className="font-semibold text-brand">
                  يُحدد بواسطة الإدارة بعد التأكيد
                </span>
              )}
            </div>
            {order.discount > 0 && (
              <div className="flex items-center justify-between text-hibiscus font-semibold text-[13px]">
                <span>خصم إضافي</span>
                <span>-{order.discount} ج.م</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-sand font-bold text-[17px] text-ink">
              <span>
                {isFeeConfirmed ? 'الإجمالي النهائي' : 'إجمالي المنتجات (قبل التوصيل)'}
              </span>
              <span className="font-display text-[26px] text-brand leading-none">
                {order.total} ج.م
              </span>
            </div>
            {!isFeeConfirmed && (
              <p className="text-[12px] text-ink-muted pt-1">
                سيتم تحديد سعر التوصيل وإضافته للفاتورة فور تأكيد الطلب من الإدارة.
              </p>
            )}
          </div>
        );
      })()}

      {/* Perforated Bottom Tear-Off Stub for Delivery PIN */}
      {mode === 'tracking' && statusKey !== 'cancelled' && statusKey !== 'rejected' && (
        <>
          <div className="ticket-perforated-divider" />
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-paper rounded-[8px] p-3.5 border border-sand">
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-[8px] bg-brand text-white flex items-center justify-center shrink-0">
                {order.deliveryPinVerified ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <KeyRound className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px] font-bold text-ink">
                    كود تأكيد الاستلام (Delivery PIN)
                  </span>
                  {prepaid && (
                    <span className="px-2 py-0.5 rounded-full bg-brand-light text-brand text-[13px] font-semibold">
                      مدفوع مسبقاً
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-ink-muted">
                  {order.deliveryPinVerified
                    ? 'تم التحقق من الكود وتسليم الطلب بنجاح'
                    : 'أعطِ هذا الكود عند استلام الطلب فقط'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              <div
                dir="ltr"
                aria-label={`كود الاستلام ${deliveryPin}`}
                className="px-3.5 py-1.5 bg-white border border-sand rounded-[8px] font-display text-[26px] tracking-widest text-ink leading-none"
              >
                {deliveryPin}
              </div>
              {deliveryPin !== '••••' && (
                <button
                  type="button"
                  onClick={handleCopyPin}
                  aria-label="نسخ كود تأكيد الاستلام"
                  className="min-h-[44px] px-3 bg-white border border-sand rounded-[8px] text-[13px] font-semibold text-ink flex items-center gap-1.5 active:bg-brand-light"
                >
                  {pinCopied ? (
                    <>
                      <Check className="w-4 h-4 text-brand" />
                      <span>نُسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-ink-muted" />
                      <span>نسخ</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {mode === 'checkout' && (
        <>
          <div className="ticket-perforated-divider" />
          <div className="flex items-center gap-2 text-[13px] text-ink-muted">
            <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
            <span>يتم إصدار كود استلام سري من 4 أرقام فور تأكيد التذكرة</span>
          </div>
        </>
      )}
    </section>
  );
};
