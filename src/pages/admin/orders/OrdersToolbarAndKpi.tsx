import React, { useState } from 'react';
import {
  Search,
  X,
  Volume2,
  VolumeX,
  AlertCircle,
  FileText,
  DollarSign,
  RefreshCw,
  SlidersHorizontal,
  Download,
  Trash2,
} from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  OrderQueueFilter,
} from '../adminConstants';

const QUEUE_BUTTONS: { id: OrderQueueFilter; label: string }[] = [
  { id: 'active', label: 'محتاج تصرف' },
  { id: 'all', label: 'الكل' },
  { id: 'new', label: 'جديد' },
  { id: 'preparing', label: 'بيتحضّر' },
  { id: 'out_for_delivery', label: ORDER_STATUS_LABELS.out_for_delivery },
  { id: 'delivered', label: 'اتسلّم' },
  { id: 'rejected_cancelled', label: 'ملغي/مرفوض' },
];

const QUEUE_SECTION_HEADINGS: Record<OrderQueueFilter, string> = {
  active: 'محتاج تصرف عليه دلوقتي',
  all: 'كل الطلبات',
  new: 'طلبات جديدة مستنية القبول',
  preparing: 'طلبات بتتحضّر وجاهزة للتوصيل',
  out_for_delivery: 'طلبات في الطريق للعملاء',
  delivered: 'الطلبات اللي اتسلّمت',
  rejected_cancelled: 'الطلبات الملغية والمرفوضة',
};

interface OrdersToolbarAndKpiProps {
  todayStats: {
    activeCount: number;
    newCount: number;
    preparingCount: number;
    outForDeliveryCount: number;
    inProgressCount: number;
    todayTotalCount: number;
    completedTodayCount: number;
    cancelledTodayCount: number;
    todayRevenue: number;
    todayAvgOrder: number;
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
  totalOrdersCount?: number;
  filteredOrdersCount?: number;
  onExportOrdersExcel?: () => void;
  onRequestBulkDeleteOrders?: () => void;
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
  totalOrdersCount = 0,
  filteredOrdersCount = 0,
  onExportOrdersExcel,
  onRequestBulkDeleteOrders,
}) => {
  const [showFilters, setShowFilters] = useState(false);
  const filtersVisible = showFilters || Boolean(searchQuery.trim()) || queueFilter !== 'active';

  return (
    <div className="space-y-6">
      {/* 1. 3-Card Hero KPI Strip matching screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Dominant Deep Emerald Action Card */}
        <button
          type="button"
          onClick={() => setQueueFilter('active')}
          className={`text-right rounded-[20px] p-5 sm:p-6 bg-[#0B6B4C] hover:bg-[#095C41] text-white shadow-[0_6px_20px_rgba(11,107,76,0.18)] transition-all cursor-pointer flex flex-col justify-between min-h-[144px] ${
            queueFilter === 'active' ? 'ring-2 ring-[#0B6B4C]/30 ring-offset-2 ring-offset-[#F3F5F4]' : ''
          }`}
        >
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[14px] font-medium text-white/85">
            <AlertCircle className="w-4 h-4 shrink-0 text-white/85" />
            <span>محتاج تصرف عليه</span>
          </div>
          <div className="text-[40px] sm:text-[44px] font-extrabold font-mono tabular-nums leading-none my-2.5 text-center sm:text-start">
            {todayStats.activeCount.toLocaleString('en-US')}
          </div>
          <div className="text-[13px] font-medium text-white/85 text-center sm:text-start">
            {todayStats.newCount.toLocaleString('en-US')} جداد ·{' '}
            {todayStats.preparingCount.toLocaleString('en-US')} بيتحضّروا ·{' '}
            {todayStats.outForDeliveryCount.toLocaleString('en-US')} في الطريق
          </div>
        </button>

        {/* Card 2: Today's Total Orders */}
        <button
          type="button"
          onClick={() => setQueueFilter('all')}
          className={`text-right rounded-[20px] p-5 sm:p-6 bg-white hover:bg-[#FCFDFC] border border-[#E6EBE8] shadow-[0_2px_12px_rgba(16,32,24,0.04)] transition-all cursor-pointer flex flex-col justify-between min-h-[144px] ${
            queueFilter === 'all' ? 'ring-2 ring-[#0B6B4C]/25' : ''
          }`}
        >
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[14px] font-medium text-[#5C6D65]">
            <FileText className="w-4 h-4 shrink-0 text-[#86948D]" />
            <span>طلبات النهاردة</span>
          </div>
          <div className="text-[40px] sm:text-[44px] font-extrabold text-[#17231E] font-mono tabular-nums leading-none my-2.5 text-center sm:text-start">
            {todayStats.todayTotalCount.toLocaleString('en-US')}
          </div>
          <div className="text-[13px] font-medium text-[#6C7C74] text-center sm:text-start">
            {todayStats.completedTodayCount.toLocaleString('en-US')} اتسلّموا ·{' '}
            {todayStats.cancelledTodayCount.toLocaleString('en-US')} ملغي
          </div>
        </button>

        {/* Card 3: Today's Delivery Revenue */}
        <div className="rounded-[20px] p-5 sm:p-6 bg-white border border-[#E6EBE8] shadow-[0_2px_12px_rgba(16,32,24,0.04)] flex flex-col justify-between min-h-[144px]">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[14px] font-medium text-[#5C6D65]">
            <DollarSign className="w-4 h-4 shrink-0 text-[#86948D]" />
            <span>كسب النهاردة (التوصيل)</span>
          </div>
          <div className="my-2.5 flex items-baseline justify-center sm:justify-start gap-1.5">
            <span className="text-[36px] sm:text-[40px] font-extrabold text-[#17231E] font-mono tabular-nums leading-none">
              {todayStats.todayRevenue.toLocaleString('en-US')}
            </span>
            <span className="text-[15px] font-bold text-[#6C7C74]">ج.م</span>
          </div>
          <div className="text-[13px] font-medium text-[#6C7C74] text-center sm:text-start">
            متوسط التوصيل {todayStats.todayAvgOrder.toLocaleString('en-US')} ج.م
          </div>
        </div>
      </div>

      {/* 2. Section Header + Compact Operational Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#17231E]">
            {QUEUE_SECTION_HEADINGS[queueFilter]}
          </h2>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-medium text-[#7B8B83]">
              الأقدم الأول — كل طلب فيه زرار واحد بس
            </span>

            <div className="flex items-center gap-1.5 flex-wrap">
              {onExportOrdersExcel && (
                <button
                  type="button"
                  onClick={onExportOrdersExcel}
                  disabled={totalOrdersCount === 0}
                  aria-label="تصدير الطلبات إلى ملف Excel"
                  className="min-h-[34px] px-2.5 py-1 rounded-[10px] border border-[#0B6B4C]/30 bg-[#E8F5EF] hover:bg-[#D8EDE3] text-[#0B6B4C] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>تصدير Excel</span>
                </button>
              )}

              {onRequestBulkDeleteOrders && (
                <button
                  type="button"
                  onClick={onRequestBulkDeleteOrders}
                  disabled={filteredOrdersCount === 0}
                  aria-label="حذف الطلبات المعروضة"
                  className="min-h-[34px] px-2.5 py-1 rounded-[10px] border border-[#F3D1D5] bg-white hover:bg-[#FDF0F1] text-[#C82333] text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>حذف الطلبات</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={filtersVisible}
                aria-label="بحث وتصفية الطلبات"
                className={`min-h-[34px] px-2.5 py-1 rounded-[10px] border text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  filtersVisible
                    ? 'bg-[#E8F5EF] border-[#0B6B4C]/30 text-[#0B6B4C]'
                    : 'bg-white border-[#E6EBE8] text-[#5C6D65] hover:text-[#17231E]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>تصفية وبحث</span>
              </button>

              {onRefreshOrders && (
                <button
                  type="button"
                  onClick={onRefreshOrders}
                  disabled={isRefreshing}
                  aria-label="تحديث الطلبات الآن"
                  className="min-h-[34px] w-[34px] rounded-[10px] border border-[#E6EBE8] bg-white hover:bg-[#F8FAF9] text-[#0B6B4C] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSoundMuted((m) => !m)}
                aria-label={soundMuted ? 'تفعيل صوت تنبيه الطلبات الجديدة' : 'كتم صوت التنبيه'}
                aria-pressed={!soundMuted}
                className="min-h-[34px] w-[34px] rounded-[10px] border border-[#E6EBE8] bg-white hover:bg-[#F8FAF9] text-[#5C6D65] flex items-center justify-center transition-colors cursor-pointer"
              >
                {soundMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#86948D]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#0B6B4C]" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Filter Tabs + Search Input */}
        {filtersVisible && (
          <div className="bg-white p-3.5 rounded-[16px] border border-[#E6EBE8] shadow-[0_2px_10px_rgba(16,32,24,0.03)] space-y-3">
            <div
              role="tablist"
              aria-label="طابور حالات الطلبات"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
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
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-[10px] text-[13px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B6B4C] text-white'
                        : 'bg-[#F3F5F4] hover:bg-[#E8ECEA] text-[#4A5A52]'
                    }`}
                  >
                    <span>{btn.label}</span>
                    <span
                      className={`text-[12px] font-mono tabular-nums ${
                        active ? 'text-white/90' : 'text-[#7B8B83]'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#7B8B83] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="بحث برقم الطلب أو هاتف العميل أو اسم المتجر"
                placeholder="ابحث برقم الطلب، اسم العميل، الهاتف، أو اسم المتجر..."
                className="w-full min-h-[40px] ps-10 pe-10 py-2 rounded-[10px] bg-[#F3F5F4] focus:bg-white border border-[#E6EBE8] text-[14px] text-[#17231E] focus:outline-none focus:border-[#0B6B4C]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#7B8B83] hover:text-[#17231E] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
