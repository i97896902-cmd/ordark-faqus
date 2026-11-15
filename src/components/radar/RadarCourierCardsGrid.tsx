import React from 'react';
import {
  Bike,
  MapPin,
  Phone,
  ExternalLink,
  Trash2,
  Package,
  Copy,
  Check,
  Search,
  Mail,
  Edit3,
  Crown,
  Lock,
} from 'lucide-react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';
import {
  assignCourierToOrder,
  deleteCourierById,
  setCourierLeaderRole,
} from '../../services/courierService';

interface RadarCourierCardsGridProps {
  couriers: DeliveryCourier[];
  filteredCouriers: DeliveryCourier[];
  selectedCourier: DeliveryCourier | null;
  activeOrdersList: Order[];
  statusFilter: 'all' | CourierStatus;
  setStatusFilter: (val: 'all' | CourierStatus) => void;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  copiedId: string | null;
  onSelectCourierId: (id: string) => void;
  onOpenEditEmailModal: (courier: DeliveryCourier) => void;
  onOpenCourierPortal: (courierId: string) => void;
  onCopyCourierUrl: (courierId: string) => void;
}

export const RadarCourierCardsGrid: React.FC<RadarCourierCardsGridProps> = ({
  filteredCouriers,
  selectedCourier,
  activeOrdersList,
  statusFilter,
  setStatusFilter,
  searchQuery,
  setSearchQuery,
  copiedId,
  onSelectCourierId,
  onOpenEditEmailModal,
  onOpenCourierPortal,
  onCopyCourierUrl,
}) => {
  return (
    <>
      <div className="flex items-center justify-between flex-wrap gap-3 bg-white p-4 rounded-[14px] border border-sand shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: 'كل الكباتن' },
              { id: 'available', label: 'متاح الآن' },
              { id: 'busy', label: 'في مهمة توصيل' },
              { id: 'offline', label: 'استراحة / غير متصل' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-[8px] text-xs font-bold transition-all ${
                statusFilter === tab.id
                  ? 'bg-ink text-white'
                  : 'bg-paper hover:bg-paper text-ink-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم الكابتن، الإيميل، الكود، أو المنطقة..."
            className="w-full ps-9 pe-3 py-2 bg-paper border border-sand rounded-[8px] text-xs focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCouriers.map((courier) => {
          const courierActiveOrders = activeOrdersList.filter(
            (o) => o.courierId === courier.id
          );
          const unassignedOrders = activeOrdersList.filter((o) => !o.courierId);

          return (
            <div
              key={courier.id}
              className={`bg-white rounded-[14px] p-5 border-2 transition-all space-y-4 ${
                selectedCourier?.id === courier.id ? 'border-brand' : 'border-sand'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    onClick={() => onSelectCourierId(courier.id)}
                    className="w-12 h-12 rounded-[14px] bg-ink text-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Bike className="w-6 h-6 text-paper" />
                  </div>
                  <div>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded bg-paper text-ink">
                        {courier.code}
                      </span>
                      <h4 className="text-sm font-bold text-ink">{courier.name}</h4>
                      {courier.isLeader ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-warning-light text-warning border border-sand">
                          <Crown className="w-3 h-3" />
                          <span>قائد المناديب</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-paper text-ink-muted border border-sand">
                          <Lock className="w-3 h-3" />
                          <span>يرى موقعه فقط</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                      {courier.vehicleDescription}
                      {courier.plateNumber ? ` • لوحة (${courier.plateNumber})` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[13px] font-bold border shrink-0 ${
                      courier.status === 'available'
                        ? 'bg-brand-light text-brand border-brand'
                        : courier.status === 'busy'
                        ? 'bg-warning-light text-warning border-sand'
                        : 'bg-paper text-ink-muted border-sand'
                    }`}
                  >
                    {courier.status === 'available'
                      ? '🟢 متاح للطلبات'
                      : courier.status === 'busy'
                      ? '🟠 في مهمة توصيل'
                      : '⚫ استراحة'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCourierLeaderRole(courier.id, !courier.isLeader)}
                    className={`px-2.5 py-1 rounded-[8px] text-[11px] font-bold border flex items-center gap-1 transition-all ${
                      courier.isLeader
                        ? 'bg-warning-light text-warning border-sand'
                        : 'bg-paper hover:bg-brand-light text-ink-muted hover:text-brand border-sand'
                    }`}
                  >
                    <Crown className="w-3 h-3" />
                    <span>{courier.isLeader ? 'إلغاء القائد' : 'تعيين كقائد'}</span>
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-[14px] bg-brand-light border border-brand flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-[8px] bg-brand text-white flex items-center justify-center shrink-0">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-brand">
                      إيميل Google المربوط بصفحة الكابتن:
                    </div>
                    {courier.email ? (
                      <div
                        className="text-xs font-mono font-bold text-ink truncate"
                        dir="ltr"
                      >
                        {courier.email}
                      </div>
                    ) : (
                      <div className="text-[13px] font-bold text-warning">
                        لم يتم تحديد إيميل جوجل بعد — اضغط لتحديده
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenEditEmailModal(courier)}
                  className="px-3 py-1.5 rounded-[8px] bg-white hover:bg-brand-light text-brand border border-brand text-[13px] font-bold flex items-center gap-1.5 transition-all shrink-0 shadow-2xs"
                >
                  <Edit3 className="w-3.5 h-3.5 text-brand" />
                  <span>{courier.email ? 'تعديل الإيميل' : 'إضافة إيميل Google'}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-[14px] bg-paper border border-sand space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-brand shrink-0" />
                    <span>مكانه الحالي: {courier.currentZone}</span>
                  </span>
                  {courier.isLiveGpsActive && (
                    <span className="text-[13px] px-2 py-0.5 rounded-full bg-brand-light text-brand font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand animate-ping" />
                      GPS مباشر
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-[13px] text-ink-muted font-mono">
                  <span>
                    {courier.latitude.toFixed(5)}° N, {courier.longitude.toFixed(5)}° E
                  </span>
                  <span>
                    آخر تحديث:{' '}
                    {new Date(courier.lastLocationUpdate).toLocaleTimeString('ar-EG', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              {courierActiveOrders.length > 0 ? (
                <div className="p-3 rounded-[14px] bg-warning-light border border-sand space-y-1.5">
                  <div className="text-[13px] font-bold text-warning flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-warning" />
                    <span>يوصل حالياً الطلبات التالية:</span>
                  </div>
                  {courierActiveOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-[8px] border border-sand"
                    >
                      <span className="font-mono font-bold text-brand">
                        {ord.orderNumber} - {ord.customerName}
                      </span>
                      <span className="text-[13px] font-bold text-ink-muted">
                        {ord.total} ج.م
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                unassignedOrders.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={async (e) => {
                        const ord = unassignedOrders.find((o) => o.id === e.target.value);
                        if (ord) {
                          await assignCourierToOrder(ord, courier, true);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-[8px] bg-brand-light border border-brand text-brand text-xs font-bold focus:outline-none"
                    >
                      <option value="" disabled>
                        + إسناد طلب نشط فوراً إلى {courier.name}...
                      </option>
                      {unassignedOrders.map((o) => (
                        <option key={o.id} value={o.id}>
                          طلب {o.orderNumber} ({o.storeName} - {o.customerName})
                        </option>
                      ))}
                    </select>
                  </div>
                )
              )}

              <div className="pt-2 border-t border-sand flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onOpenCourierPortal(courier.id)}
                    className="px-3.5 py-2 rounded-[8px] bg-ink hover:bg-ink text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                  >
                    <Bike className="w-3.5 h-3.5 text-paper" />
                    <span>صفحة المندوب</span>
                  </button>

                  <button
                    onClick={() => onCopyCourierUrl(courier.id)}
                    className="px-3 py-2 rounded-[8px] bg-paper hover:bg-paper text-ink text-xs font-bold flex items-center gap-1 transition-all"
                    title="نسخ رابط صفحة المندوب لإرساله له"
                  >
                    {copiedId === courier.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-brand" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ الرابط</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${courier.phone}`}
                    className="p-2 rounded-[8px] bg-brand-light hover:bg-brand-light text-brand border border-brand transition-colors"
                    title="اتصال هاتفي بالكابتن"
                  >
                    <Phone className="w-4 h-4" />
                  </a>

                  <a
                    href={`https://www.google.com/maps?q=${courier.latitude},${courier.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-[8px] bg-warning-light hover:bg-warning-light text-warning border border-sand transition-colors"
                    title="فتح موقع الكابتن على خرائط جوجل"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <button
                    onClick={() => deleteCourierById(courier.id)}
                    className="p-2 rounded-[8px] bg-hibiscus-light hover:bg-hibiscus-light text-hibiscus border border-hibiscus transition-colors"
                    title="حذف المندوب"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
