import React, { useState } from 'react';
import {
  Download,
  Store,
  Search,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Percent,
} from 'lucide-react';
import {
  Order,
  Store as StoreType,
} from '../../types';
import { AppAnalyticsStats } from '../../services/adminService';
import { useDiscounts } from '../../context/DiscountContext';
import { computeDiscountsAnalytics } from '../../../shared';
import {
  useAdminReports,
  ReportPeriod,
} from './reports/useAdminReports';
import { SingleRestaurantReportView } from './reports/SingleRestaurantReportView';
import { ReportsTablesView } from './reports/ReportsTablesView';

export type { ReportPeriod };

export const FINANCIAL_REPORTS_PASSWORD = '15112026';
const REPORTS_UNLOCK_SESSION_KEY = 'orderak_financial_reports_unlocked_v1';

interface ReportsTabProps {
  orders: Order[];
  stores: StoreType[];
  appAnalytics: AppAnalyticsStats;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  initialSelectedStoreId?: string | null;
  onClearInitialStoreId?: () => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  orders,
  stores,
  onNotify,
  initialSelectedStoreId,
  onClearInitialStoreId,
}) => {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(REPORTS_UNLOCK_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const reports = useAdminReports(
    orders,
    stores,
    onNotify,
    initialSelectedStoreId
  );
  const { discounts, nowMs } = useDiscounts();
  const discountAnalytics = React.useMemo(
    () => computeDiscountsAnalytics(discounts, [], orders, nowMs),
    [discounts, orders, nowMs]
  );

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === FINANCIAL_REPORTS_PASSWORD) {
      setIsUnlocked(true);
      setPasswordError(null);
      setPasswordInput('');
      try {
        sessionStorage.setItem(REPORTS_UNLOCK_SESSION_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      onNotify('تم فتح قسم الماليات وتقارير المطاعم بنجاح ✓', 'success');
    } else {
      setPasswordError('كلمة المرور غير صحيحة. يرجى إدخال الرقم السري الصحيح للماليات والتقارير.');
    }
  };

  const handleLockReports = () => {
    setIsUnlocked(false);
    setPasswordInput('');
    setPasswordError(null);
    try {
      sessionStorage.removeItem(REPORTS_UNLOCK_SESSION_KEY);
    } catch {
      // ignore
    }
    onNotify('تم قفل صفحة الماليات وتقارير المطاعم', 'success');
  };

  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white rounded-[14px] border border-[#E5EAE7] p-6 sm:p-8 text-center space-y-5 shadow-xs">
        <div className="w-14 h-14 rounded-[14px] bg-brand-light text-brand flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-[18px] font-bold text-ink">
            حماية الماليات وتقارير المطاعم
          </h2>
          <p className="text-[13px] text-ink-muted leading-relaxed">
            {reports.selectedRestaurant
              ? `أدخل كلمة المرور لعرض التقرير المالي لمطعم «${reports.selectedRestaurant.name}»`
              : 'أدخل كلمة المرور الخاصة بالإدارة لعرض الماليات وتقارير مبيعات المطاعم.'}
          </p>
        </div>

        <form onSubmit={handleUnlockSubmit} className="space-y-3 text-right">
          <div>
            <label
              htmlFor="financial-reports-password"
              className="block text-[13px] font-bold text-ink-secondary mb-1.5"
            >
              كلمة مرور الماليات والتقارير
            </label>
            <div className="relative">
              <input
                id="financial-reports-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoFocus
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                placeholder="••••••••"
                className={`w-full min-h-[44px] ps-10 pe-4 py-2 bg-[#F5F7F6] focus:bg-white rounded-[8px] border text-[15px] font-mono text-ink text-center focus:outline-none ${
                  passwordError
                    ? 'border-hibiscus focus:border-hibiscus'
                    : 'border-[#E5EAE7] focus:border-brand'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute start-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {passwordError && (
              <p className="text-[12px] font-bold text-hibiscus mt-1.5 text-center">
                {passwordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-5 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>فتح الماليات والتقارير</span>
          </button>
        </form>
      </div>
    );
  }

  if (reports.selectedRestaurant) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleLockReports}
            className="min-h-[36px] px-3 py-1.5 rounded-[8px] bg-white border border-[#E5EAE7] hover:bg-[#F5F7F6] text-ink-secondary hover:text-ink text-[12px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-brand" />
            <span>قفل تقارير المطاعم والماليات</span>
          </button>
        </div>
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
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-brand text-white text-[14px] font-bold self-start lg:self-auto">
          <Store className="w-4 h-4" />
          <span>مبيعات المطاعم ({reports.restaurantSalesList.length})</span>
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
              placeholder="ابحث عن مطعم..."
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

          <button
            type="button"
            onClick={handleLockReports}
            className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-[#F5F7F6] border border-[#E5EAE7] hover:bg-[#EAEFEC] text-ink-secondary hover:text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4 text-brand" />
            <span>قفل الماليات</span>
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
            إجمالي رسوم التوصيل ({reports.periodLabel})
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

      {/* Discount & Promotions Summary Strip */}
      <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4 flex flex-wrap items-center justify-between gap-3 tabular-nums">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
            <Percent className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[14px] font-bold text-ink">ملخص تقارير الخصومات والعروض</div>
            <div className="text-[12px] text-ink-muted">
              الخصومات النشطة: <strong className="text-[#0B6B4C]">{discountAnalytics.activeDiscountsCount}</strong> ·
              المجدولة: <strong>{discountAnalytics.scheduledDiscountsCount}</strong> ·
              المنتهية: <strong>{discountAnalytics.expiredDiscountsCount}</strong>
            </div>
          </div>
        </div>
        <div className="text-end">
          <div className="text-[12px] text-ink-muted">إجمالي الخصومات الممنوحة للعملاء</div>
          <div className="text-[18px] font-bold text-[#C82333] font-mono">
            {discountAnalytics.totalDiscountValueGranted.toLocaleString('ar-EG')} ج.م
          </div>
        </div>
      </div>

      <ReportsTablesView
        periodLabel={reports.periodLabel}
        restaurantSalesList={reports.restaurantSalesList}
        onSelectStoreId={(id) => reports.setSelectedStoreId(id)}
      />
    </div>
  );
};
