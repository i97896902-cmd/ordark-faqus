import React from 'react';
import {
  Download,
  ArrowRight,
  Printer,
  FileText,
  ShoppingBag,
} from 'lucide-react';
import { ORDER_STATUS_LABELS } from '../adminConstants';
import {
  ReportPeriod,
  RestaurantReportItem,
} from './useAdminReports';

interface SingleRestaurantReportViewProps {
  selectedRestaurant: RestaurantReportItem;
  allRestaurantsData: RestaurantReportItem[];
  selectedRestaurantTopItems: {
    name: string;
    quantitySold: number;
    unitPrice: number;
    totalRevenue: number;
    ordersCount: number;
  }[];
  period: ReportPeriod;
  setPeriod: (p: ReportPeriod) => void;
  periodLabel: string;
  onSelectStoreId: (id: string | null) => void;
  onClearInitialStoreId?: () => void;
  onExportSingleStoreCsv: () => void;
}

export const SingleRestaurantReportView: React.FC<SingleRestaurantReportViewProps> = ({
  selectedRestaurant,
  allRestaurantsData,
  selectedRestaurantTopItems,
  period,
  setPeriod,
  periodLabel,
  onSelectStoreId,
  onClearInitialStoreId,
  onExportSingleStoreCsv,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => {
              onSelectStoreId(null);
              onClearInitialStoreId?.();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-[8px] bg-[#F5F7F6] hover:bg-[#EAEFEC] border border-[#E5EAE7] text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>كل المطاعم</span>
          </button>

          <div className="flex items-center gap-3">
            {selectedRestaurant.logo ? (
              <img
                src={selectedRestaurant.logo}
                alt={selectedRestaurant.name}
                className="w-11 h-11 rounded-[10px] object-cover border border-[#E5EAE7] bg-[#F5F7F6] shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-[10px] bg-[#F5F7F6] text-ink font-bold flex items-center justify-center shrink-0">
                {selectedRestaurant.name.slice(0, 1)}
              </div>
            )}
            <div>
              <h2 className="text-[18px] font-bold text-ink">
                تقرير مبيعات: {selectedRestaurant.name}
              </h2>
              <p className="text-[12px] text-ink-muted">
                {selectedRestaurant.category} ·{' '}
                {selectedRestaurant.isOpen ? 'مفتوح حالياً' : 'مغلق حالياً'} · توصيل{' '}
                {selectedRestaurant.deliveryFee} ج.م
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="اختر مطعماً آخر لعرض تقريره"
            value={selectedRestaurant.id}
            onChange={(e) => onSelectStoreId(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-[#F5F7F6] border border-[#E5EAE7] text-[13px] font-bold text-ink focus:outline-none focus:border-brand"
          >
            {allRestaurantsData.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>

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
                onClick={() => setPeriod(p.id)}
                className={`min-h-[34px] px-3 py-1 rounded-[7px] text-[13px] font-bold transition-colors cursor-pointer ${
                  period === p.id
                    ? 'bg-brand text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportSingleStoreCsv}
            className="min-h-[38px] px-3.5 py-1.5 rounded-[8px] bg-white border border-[#E5EAE7] hover:bg-[#F5F7F6] text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-brand" />
            <span>تصدير كشف المطعم CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-white border border-[#E5EAE7] hover:bg-[#F5F7F6] text-ink text-[13px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-ink-muted" />
            <span>طباعة</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">مبيعات المطعم اليوم</div>
          <div className="text-[22px] font-bold text-ink font-mono mt-1">
            {selectedRestaurant.today.subtotalSales.toLocaleString('ar-EG')}{' '}
            <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            {selectedRestaurant.today.deliveredCount} طلب مكتمل · إجمالي بالخدمة:{' '}
            {selectedRestaurant.today.totalCollected} ج.م
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">مبيعات المطعم هذا الأسبوع</div>
          <div className="text-[22px] font-bold text-ink font-mono mt-1">
            {selectedRestaurant.week.subtotalSales.toLocaleString('ar-EG')}{' '}
            <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            {selectedRestaurant.week.deliveredCount} طلب مكتمل · إجمالي بالخدمة:{' '}
            {selectedRestaurant.week.totalCollected} ج.م
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">مبيعات المطعم هذا الشهر</div>
          <div className="text-[22px] font-bold text-ink font-mono mt-1">
            {selectedRestaurant.month.subtotalSales.toLocaleString('ar-EG')}{' '}
            <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            {selectedRestaurant.month.deliveredCount} طلب مكتمل · إجمالي بالخدمة:{' '}
            {selectedRestaurant.month.totalCollected} ج.م
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5EAE7] p-4">
          <div className="text-[13px] text-ink-muted">
            صافي حساب المطعم ({periodLabel})
          </div>
          <div className="text-[22px] font-bold text-brand font-mono mt-1">
            {selectedRestaurant.selected.subtotalSales.toLocaleString('ar-EG')}{' '}
            <span className="text-[12px] font-sans font-normal text-ink-muted">ج.م</span>
          </div>
          <div className="text-[12px] text-ink-muted mt-1">
            رسوم التوصيل: {selectedRestaurant.selected.deliveryFees} ج.م · الكاش الكلي:{' '}
            {selectedRestaurant.selected.totalCollected} ج.م
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 bg-white rounded-[12px] border border-[#E5EAE7] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E5EAE7] flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-ink flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-brand" />
              <span>مبيعات الأصناف ({periodLabel})</span>
            </h3>
            <span className="text-[12px] text-ink-muted">
              {selectedRestaurantTopItems.length} صنف
            </span>
          </div>

          {selectedRestaurantTopItems.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-ink-muted">
              لا توجد أصناف مباعة خلال هذه الفترة.
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAE7] max-h-[460px] overflow-y-auto">
              {selectedRestaurantTopItems.map((item) => (
                <div
                  key={item.name}
                  className="px-4 py-3 flex items-center justify-between gap-2 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-ink truncate">{item.name}</div>
                    <div className="text-[12px] text-ink-muted">
                      الكمية المباعة: <strong>{item.quantitySold}</strong> · في{' '}
                      {item.ordersCount} طلب
                    </div>
                  </div>
                  <div className="text-left shrink-0 font-mono font-bold text-brand">
                    {item.totalRevenue.toLocaleString('ar-EG')} ج.م
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 bg-white rounded-[12px] border border-[#E5EAE7] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E5EAE7] flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-ink flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand" />
              <span>
                كشف فواتير وطلبات «{selectedRestaurant.name}» ({periodLabel})
              </span>
            </h3>
            <span className="text-[12px] text-ink-muted">
              {selectedRestaurant.periodOrders.length} فاتورة
            </span>
          </div>

          {selectedRestaurant.periodOrders.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-ink-muted">
              لا توجد طلبات مسجلة لهذا المطعم خلال ({periodLabel}). جرّب التبديل إلى «الأسبوع» أو «الشهر» أو «الكل».
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-right border-collapse">
                <thead>
                  <tr className="bg-[#F8FAF9] border-b border-[#E5EAE7] text-[12px] font-bold text-ink-muted">
                    <th className="py-3 px-3">رقم الطلب</th>
                    <th className="py-3 px-3">الوقت</th>
                    <th className="py-3 px-3">العميل</th>
                    <th className="py-3 px-3">الأصناف</th>
                    <th className="py-3 px-3">المندوب</th>
                    <th className="py-3 px-3">صافي الوجبات</th>
                    <th className="py-3 px-3">الإجمالي</th>
                    <th className="py-3 px-3">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAE7] text-[13px]">
                  {selectedRestaurant.periodOrders.map((ord) => {
                    const foodSubtotal =
                      ord.subtotal ||
                      Math.max(0, (ord.total || 0) - (ord.deliveryFee || 0));
                    const itemsText = (ord.items || [])
                      .map(
                        (it) =>
                          `${it.quantity}× ${
                            it.productName || it.product?.name || 'صنف'
                          }`
                      )
                      .join('، ');

                    return (
                      <tr key={ord.id} className="hover:bg-[#F8FAF9]">
                        <td className="py-3 px-3 font-mono font-bold text-ink">
                          #{ord.orderNumber}
                        </td>
                        <td className="py-3 px-3 text-ink-muted font-mono text-[12px]">
                          {new Date(ord.createdAt).toLocaleDateString('ar-EG', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-ink">{ord.customerName}</div>
                          <div className="text-[11px] text-ink-muted font-mono" dir="ltr">
                            {ord.customerPhone}
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[200px]">
                          <div className="truncate text-ink-secondary" title={itemsText}>
                            {itemsText || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-ink-secondary">
                          {ord.courierName || 'غير معين'}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-ink">
                          {foodSubtotal} ج.م
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-brand">
                          {ord.total} ج.م
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`font-bold text-[12px] ${
                              ord.status === 'delivered'
                                ? 'text-brand'
                                : ord.status === 'cancelled' ||
                                  ord.status === 'rejected'
                                ? 'text-hibiscus'
                                : 'text-ink-secondary'
                            }`}
                          >
                            {ORDER_STATUS_LABELS[ord.status]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
