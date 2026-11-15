import React from 'react';
import {
  Search,
  X,
  Volume2,
  VolumeX,
  Check,
  Bike,
  Clock,
  Banknote,
  RefreshCw,
} from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  OrderQueueFilter,
} from '../adminConstants';

const QUEUE_BUTTONS: { id: OrderQueueFilter; label: string }[] = [
  { id: 'active', label: 'النشطة' },
  { id: 'all', label: 'الكل' },
  { id: 'new', label: ORDER_STATUS_LABELS.new },
  { id: 'preparing', label: ORDER_STATUS_LABELS.preparing },
  { id: 'out_for_delivery', label: ORDER_STATUS_LABELS.out_for_delivery },
  { id: 'delivered', label: ORDER_STATUS_LABELS.delivered },
  { id: 'rejected_cancelled', label: 'ملغي/مرفوض' },
];

interface OrdersToolbarAndKpiProps {
  todayStats: {
    newCount: number;
    inProgressCount: number;
    completedTodayCount: number;
    todayRevenue: number;
  };
  queueCounts: Record<OrderQueueFilter, number>;
  queueFilter: OrderQueueFilter;
  setQueueFilter: (f: OrderQueueFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  soundMuted: boolean;
  setSoundMuted: React.Dispatch<React.SetStateAction<boolean>>;
  isRefreshing?: boolean;
  onRefreshOrders?: () => void;
}

export const OrdersToolbarAndKpi: React.FC<OrdersToolbarAndKpiProps> = ({
  todayStats,
  queueCounts,
  queueFilter,
  setQueueFilter,
  searchQuery,
  setSearchQuery,
  soundMuted,
  setSoundMuted,
  isRefreshing,
  onRefreshOrders,
}) => {
  return (
    <>
      {/* 1. Calm, Unified Today KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-[12px] bg-white border border-[#E5EAE7] flex items-center justify-between">
          <div>
            <div className="text-[13px] text-ink-muted">طلبات جديدة</div>
            <div className="text-[22px] font-bold text-ink font-mono tabular-nums mt-0.5">
              {todayStats.newCount}
            </div>
          </div>
          <Clock className="w-5 h-5 text-ink-muted shrink-0" />
        </div>

        <div className="p-4 rounded-[12px] bg-white border border-[#E5EAE7] flex items-center justify-between">
          <div>
            <div className="text-[13px] text-ink-muted">قيد التنفيذ</div>
            <div className="text-[22px] font-bold text-ink font-mono tabular-nums mt-0.5">
              {todayStats.inProgressCount}
            </div>
          </div>
          <Bike className="w-5 h-5 text-ink-muted shrink-0" />
        </div>

        <div className="p-4 rounded-[12px] bg-white border border-[#E5EAE7] flex items-center justify-between">
          <div>
            <div className="text-[13px] text-ink-muted">مكتملة اليوم</div>
            <div className="text-[22px] font-bold text-brand font-mono tabular-nums mt-0.5">
              {todayStats.completedTodayCount}
            </div>
          </div>
          <Check className="w-5 h-5 text-brand shrink-0" />
        </div>

        <div className="p-4 rounded-[12px] bg-white border border-[#E5EAE7] flex items-center justify-between">
          <div>
            <div className="text-[13px] text-ink-muted">مبيعات اليوم (كاش)</div>
            <div className="text-[22px] font-bold text-ink font-mono tabular-nums mt-0.5">
              {todayStats.todayRevenue.toLocaleString('ar-EG')}{' '}
              <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
            </div>
          </div>
          <Banknote className="w-5 h-5 text-brand shrink-0" />
        </div>
      </div>

      {/* 2. Clean Filter Bar + Search + Sound Toggle */}
      <div className="bg-white p-3.5 sm:p-4 rounded-[12px] border border-[#E5EAE7] space-y-3">
        <div
          role="tablist"
          aria-label="طابور حالات الطلبات"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
        >
          {QUEUE_BUTTONS.map((btn) => {
            const active = queueFilter === btn.id;
            const count = queueCounts[btn.id];
            return (
              <button
                key={btn.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setQueueFilter(btn.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-[8px] text-[13px] font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand text-white'
                    : 'bg-[#F5F7F6] hover:bg-[#EAEFEC] text-ink-secondary'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`text-[12px] font-mono ${
                    active ? 'text-white/90' : 'text-ink-muted'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="بحث برقم الطلب أو هاتف العميل أو اسم المتجر"
              placeholder="ابحث برقم الطلب، هاتف العميل، أو اسم المتجر..."
              className="w-full min-h-[40px] ps-10 pe-10 py-2 rounded-[8px] bg-[#F5F7F6] focus:bg-white border border-[#E5EAE7] text-[14px] text-ink focus:outline-none focus:border-brand"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onRefreshOrders && (
              <button
                type="button"
                onClick={onRefreshOrders}
                disabled={isRefreshing}
                aria-label="تحديث الطلبات الآن"
                className="min-h-[40px] px-3.5 py-1.5 rounded-[8px] border border-[#E5EAE7] bg-[#F5F7F6] hover:bg-white text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-brand ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSoundMuted((m) => !m)}
              aria-label={soundMuted ? 'تفعيل صوت تنبيه الطلبات الجديدة' : 'كتم صوت التنبيه'}
              aria-pressed={!soundMuted}
              className="min-h-[40px] px-3.5 py-1.5 rounded-[8px] border border-[#E5EAE7] bg-[#F5F7F6] hover:bg-white text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-ink-muted" />
              ) : (
                <Volume2 className="w-4 h-4 text-brand" />
              )}
              <span>{soundMuted ? 'الصوت مكتوم' : 'صوت التنبيه مفعّل'}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
