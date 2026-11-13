import React from 'react';
import {
  Clock,
  FileText,
  CheckCircle2,
  ChefHat,
  Bike,
  XCircle,
  History,
} from 'lucide-react';
import { Order, OrderStatus, OrderStatusHistoryEntry } from '../types';

interface OrderStatusTimelineProps {
  order: Order;
}

const STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    actorLabel: string;
    icon: React.ElementType;
    badgeClass: string;
  }
> = {
  new: {
    label: 'تم استلام الطلب',
    actorLabel: 'العميل',
    icon: Clock,
    badgeClass: 'bg-brand-light text-brand border-sand',
  },
  under_review: {
    label: 'قيد المراجعة',
    actorLabel: 'الإدارة',
    icon: FileText,
    badgeClass: 'bg-warning-light text-warning border-sand',
  },
  accepted: {
    label: 'تم قبول الطلب',
    actorLabel: 'الإدارة',
    icon: CheckCircle2,
    badgeClass: 'bg-brand-light text-brand border-sand',
  },
  preparing: {
    label: 'قيد التحضير في المتجر',
    actorLabel: 'المتجر',
    icon: ChefHat,
    badgeClass: 'bg-warning-light text-warning border-sand',
  },
  out_for_delivery: {
    label: 'في الطريق مع الكابتن',
    actorLabel: 'الكابتن',
    icon: Bike,
    badgeClass: 'bg-brand-light text-brand border-sand',
  },
  delivered: {
    label: 'تم التوصيل والتسليم',
    actorLabel: 'الكابتن',
    icon: CheckCircle2,
    badgeClass: 'bg-brand text-white border-brand',
  },
  rejected: {
    label: 'تم رفض الطلب',
    actorLabel: 'الإدارة',
    icon: XCircle,
    badgeClass: 'bg-hibiscus-light text-hibiscus border-hibiscus',
  },
  cancelled: {
    label: 'تم إلغاء الطلب',
    actorLabel: 'النظام',
    icon: XCircle,
    badgeClass: 'bg-paper text-ink-muted border-sand',
  },
};

export const OrderStatusTimeline: React.FC<OrderStatusTimelineProps> = ({ order }) => {
  const entries: OrderStatusHistoryEntry[] =
    Array.isArray(order.statusHistory) && order.statusHistory.length > 0
      ? order.statusHistory
      : [
          {
            status: order.status,
            timestamp: order.createdAt,
            note: order.statusNotes || 'تم تسجيل الطلب',
            actor: 'customer',
          },
        ];

  return (
    <section
      aria-labelledby="timeline-heading"
      className="bg-white rounded-[14px] border border-sand p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-brand shrink-0" />
          <h2 id="timeline-heading" className="text-[17px] font-bold text-ink">
            السجل الزمني لحالة الطلب
          </h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-paper border border-sand text-[13px] font-semibold text-ink-muted">
          {entries.length} تحديثات
        </span>
      </div>

      <ol className="relative border-s-2 border-sand ms-3 space-y-4">
        {entries.map((entry, idx) => {
          const meta = STATUS_META[entry.status] || STATUS_META.new;
          const Icon = meta.icon;
          const isLatest = idx === entries.length - 1;
          const formattedTime = new Date(entry.timestamp).toLocaleTimeString('ar-EG', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          const formattedDate = new Date(entry.timestamp).toLocaleDateString('ar-EG', {
            day: 'numeric',
            month: 'short',
          });

          return (
            <li key={`${entry.status}-${entry.timestamp}-${idx}`} className="ms-5">
              <span
                className={`absolute -start-3.5 flex items-center justify-center w-7 h-7 rounded-full border ${
                  isLatest
                    ? 'bg-brand text-white border-brand'
                    : 'bg-paper text-ink-muted border-sand'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>

              <div
                className={`p-3.5 rounded-[8px] border ${
                  isLatest ? 'bg-brand-light/40 border-brand' : 'bg-paper/60 border-sand'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-bold text-ink">{meta.label}</span>
                    {isLatest && (
                      <span className="px-2 py-0.5 rounded-full bg-brand text-white text-[13px] font-semibold">
                        الحالة الحالية
                      </span>
                    )}
                  </div>
                  <time
                    dateTime={entry.timestamp}
                    className="text-[13px] font-mono text-ink-muted"
                  >
                    {formattedDate} — {formattedTime}
                  </time>
                </div>

                {entry.note && (
                  <p className="text-[13px] text-ink-muted mt-1.5">{entry.note}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
