import React from 'react';
import {
  RestaurantReportItem,
  CourierReportItem,
} from './useAdminReports';

interface ReportsTablesViewProps {
  viewMode: 'stores' | 'couriers';
  periodLabel: string;
  restaurantSalesList: RestaurantReportItem[];
  courierSalesList: CourierReportItem[];
  onSelectStoreId: (id: string) => void;
}

export const ReportsTablesView: React.FC<ReportsTablesViewProps> = ({
  viewMode,
  periodLabel,
  restaurantSalesList,
  courierSalesList,
  onSelectStoreId,
}) => {
  if (viewMode === 'stores') {
    return (
      <div className="bg-white rounded-[12px] border border-[#E5EAE7] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E5EAE7] flex items-center justify-between">
          <h2 className="text-[16px] font-bold text-ink">
            جدول مبيعات المطاعم (اليوم · الأسبوع · الشهر)
          </h2>
          <span className="text-[12px] text-ink-muted">
            اضغط على أي مطعم لفتح صفحة التقرير الكاملة الخاصة به
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right border-collapse">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#E5EAE7] text-[12px] font-bold text-ink-muted">
                <th className="py-3 px-4">المطعم</th>
                <th className="py-3 px-3">اليوم</th>
                <th className="py-3 px-3">الأسبوع (7 أيام)</th>
                <th className="py-3 px-3">الشهر (30 يوماً)</th>
                <th className="py-3 px-3">صافي الوجبات ({periodLabel})</th>
                <th className="py-3 px-3">إجمالي الكاش ({periodLabel})</th>
                <th className="py-3 px-3 text-left">صفحة التقرير</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAE7] text-[14px]">
              {restaurantSalesList.map((st) => (
                <tr
                  key={st.id}
                  onClick={() => onSelectStoreId(st.id)}
                  className="hover:bg-[#F8FAF9] cursor-pointer transition-colors"
                >
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      {st.logo ? (
                        <img
                          src={st.logo}
                          alt={st.name}
                          className="w-9 h-9 rounded-[8px] object-cover border border-[#E5EAE7] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-[8px] bg-[#F5F7F6] text-ink font-bold flex items-center justify-center shrink-0">
                          {st.name.slice(0, 1)}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-ink">{st.name}</div>
                        <div className="text-[12px] text-ink-muted">{st.category}</div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="font-bold text-ink font-mono">
                      {st.today.subtotalSales.toLocaleString('ar-EG')} ج.م
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      {st.today.deliveredCount} طلب
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="font-bold text-ink font-mono">
                      {st.week.subtotalSales.toLocaleString('ar-EG')} ج.م
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      {st.week.deliveredCount} طلب
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="font-bold text-ink font-mono">
                      {st.month.subtotalSales.toLocaleString('ar-EG')} ج.م
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      {st.month.deliveredCount} طلب
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="font-bold text-brand font-mono">
                      {st.selected.subtotalSales.toLocaleString('ar-EG')} ج.م
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      توصيل: {st.selected.deliveryFees} ج.م
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="font-bold text-ink font-mono">
                      {st.selected.totalCollected.toLocaleString('ar-EG')} ج.م
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      {st.selected.deliveredCount} مكتمل
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-left">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectStoreId(st.id);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-[8px] bg-[#F5F7F6] hover:bg-brand hover:text-white border border-[#E5EAE7] text-[12px] font-bold text-ink transition-colors cursor-pointer"
                    >
                      تقرير المطعم ←
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-[12px] border border-[#E5EAE7] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[#E5EAE7] flex items-center justify-between">
        <h2 className="text-[16px] font-bold text-ink">
          جدول مبيعات وتحصيلات المناديب (اليوم · الأسبوع · الشهر)
        </h2>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[740px] text-right border-collapse">
          <thead>
            <tr className="bg-[#F8FAF9] border-b border-[#E5EAE7] text-[12px] font-bold text-ink-muted">
              <th className="py-3 px-4">المندوب</th>
              <th className="py-3 px-3">اليوم</th>
              <th className="py-3 px-3">الأسبوع (7 أيام)</th>
              <th className="py-3 px-3">الشهر (30 يوماً)</th>
              <th className="py-3 px-3">أجر المندوب ({periodLabel})</th>
              <th className="py-3 px-3">توريد المطاعم ({periodLabel})</th>
              <th className="py-3 px-3">إجمالي الكاش ({periodLabel})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAE7] text-[14px]">
            {courierSalesList.map((c) => (
              <tr key={c.id} className="hover:bg-[#F8FAF9]">
                <td className="py-3.5 px-4">
                  <div className="font-bold text-ink">{c.name}</div>
                  <div className="text-[12px] text-ink-muted font-mono" dir="ltr">
                    {c.phone} · {c.zone}
                  </div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-ink font-mono">
                    {c.today.totalCollected.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    {c.today.deliveredCount} توصيلة
                  </div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-ink font-mono">
                    {c.week.totalCollected.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    {c.week.deliveredCount} توصيلة
                  </div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-ink font-mono">
                    {c.month.totalCollected.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    {c.month.deliveredCount} توصيلة
                  </div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-brand font-mono">
                    {c.selected.deliveryFees.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    {c.selected.deliveredCount} توصيلة
                  </div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-ink font-mono">
                    {c.selected.subtotalSales.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">حساب الوجبات</div>
                </td>

                <td className="py-3.5 px-3">
                  <div className="font-bold text-ink font-mono">
                    {c.selected.totalCollected.toLocaleString('ar-EG')} ج.م
                  </div>
                  <div className="text-[12px] text-ink-muted">إجمالي التحصيل</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
