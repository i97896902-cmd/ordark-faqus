import React from 'react';
import {
  Download,
  Store,
  Bike,
  Search,
} from 'lucide-react';
import {
  Order,
  Store as StoreType,
  DeliveryCourier,
} from '../../types';
import { AppAnalyticsStats } from '../../services/adminService';
import {
  useAdminReports,
  ReportPeriod,
} from './reports/useAdminReports';
import { SingleRestaurantReportView } from './reports/SingleRestaurantReportView';
import { ReportsTablesView } from './reports/ReportsTablesView';

export type { ReportPeriod };

interface ReportsTabProps {
  orders: Order[];
  stores: StoreType[];
  couriers: DeliveryCourier[];
  appAnalytics: AppAnalyticsStats;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  initialSelectedStoreId?: string | null;
  onClearInitialStoreId?: () => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  orders,
  stores,
  couriers,
  onNotify,
  initialSelectedStoreId,
  onClearInitialStoreId,
}) => {
  const reports = useAdminReports(
    orders,
    stores,
    couriers,
    onNotify,
    initialSelectedStoreId
  );

  if (reports.selectedRestaurant) {
    return (
      <SingleRestaurantReportView
        selectedRestaurant={reports.selectedRestaurant}
        allRestaurantsData={reports.allRestaurantsData}
        selectedRestaurantTopItems={reports.selectedRestaurantTopItems}
        period={reports.period}
        setPeriod={reports.setPeriod}
        periodLabel={reports.periodLabel}
        onSelectStoreId={reports.setSelectedStoreId}
        onClearInitialStoreId={onClearInitialStoreId}
        onExportSingleStoreCsv={reports.handleExportSingleStoreCsv}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#F5F7F6] p-1 rounded-[10px] border border-[#E5EAE7]">
          <button
            type="button"
            onClick={() => reports.setViewMode('stores')}
            className={`min-h-[40px] px-4 py-1.5 rounded-[8px] text-[14px] font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              reports.viewMode === 'stores'
                ? 'bg-brand text-white'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>مبيعات المطاعم ({reports.restaurantSalesList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => reports.setViewMode('couriers')}
            className={`min-h-[40px] px-4 py-1.5 rounded-[8px] text-[14px] font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              reports.viewMode === 'couriers'
                ? 'bg-brand text-white'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Bike className="w-4 h-4" />
            <span>مبيعات المناديب ({reports.courierSalesList.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#F5F7F6] p-1 rounded-[10px] border border-[#E5EAE7]">
            {(
              [
                { id: 'today', label: 'اليوم' },
                { id: 'week', label: 'الأسبوع' },
                { id: 'month', label: 'الشهر' },
                { id: 'all', label: 'الكل' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => reports.setPeriod(p.id)}
                className={`min-h-[36px] px-3 py-1 rounded-[7px] text-[13px] font-bold transition-colors cursor-pointer ${
                  reports.period === p.id
                    ? 'bg-white text-ink shadow-xs border border-[#E5EAE7]'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={reports.searchQuery}
              onChange={(e) => reports.setSearchQuery(e.target.value)}
              placeholder={
                reports.viewMode === 'stores' ? 'ابحث عن مطعم...' : 'ابحث عن مندوب...'
              }
              className="w-full ps-9 pe-3 min-h-[38px] bg-[#F5F7F6] focus:bg-white rounded-[8px] border border-[#E5EAE7] text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>

          <button
            type="button"
            onClick={reports.handleExportSummaryCsv}
            className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-white border border-[#E5EAE7] hover:bg-[#F5F7F6] text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-brand" />
            <span>تصدير CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">
            إجمالي الكاش المحصّل ({reports.periodLabel})
          </div>
          <div className="text-[24px] font-bold text-ink font-mono mt-1">
            {reports.summary.totalCollected.toLocaleString('ar-EG')}{' '}
            <span className="text-[13px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            {reports.summary.deliveredCount} طلب مكتمل · {reports.summary.activeCount} قيد التنفيذ
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">
            صافي مبيعات المطاعم ({reports.periodLabel})
          </div>
          <div className="text-[24px] font-bold text-brand font-mono mt-1">
            {reports.summary.subtotalSales.toLocaleString('ar-EG')}{' '}
            <span className="text-[13px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            قيمة الوجبات بدون رسوم التوصيل
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">
            إجمالي أجور المناديب ({reports.periodLabel})
          </div>
          <div className="text-[24px] font-bold text-ink font-mono mt-1">
            {reports.summary.deliveryFees.toLocaleString('ar-EG')}{' '}
            <span className="text-[13px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            إجمالي رسوم التوصيل للطلبات المكتملة
          </div>
        </div>
      </div>

      <ReportsTablesView
        viewMode={reports.viewMode}
        periodLabel={reports.periodLabel}
        restaurantSalesList={reports.restaurantSalesList}
        courierSalesList={reports.courierSalesList}
        onSelectStoreId={(id) => reports.setSelectedStoreId(id)}
      />
    </div>
  );
};
