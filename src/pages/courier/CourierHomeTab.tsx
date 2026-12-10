import React from 'react';
import {
  Bike,
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  PowerOff,
  Store,
  Wallet,
  XCircle,
} from 'lucide-react';
import { DeliveryCourier, Order } from '../../types';
import { CourierFinancialSummary, formatDistanceArabic, getOrderAddressText } from '../../utils/geofence';
import { isOrderPrepaid } from '../../services/orderService';

interface AvailableOrderWithDistance {
  order: Order;
  distanceMeters: number;
  targetLabel: string;
}

interface CourierHomeTabProps {
  activeCourier: DeliveryCourier;
  isOffline: boolean;
  financialSummary: CourierFinancialSummary;
  currentOrder: Order | null;
  availableOrders: AvailableOrderWithDistance[];
  actionLoadingOrderId: string | null;
  onStartPickup: (order: Order) => Promise<void>;
  onOpenOrderDetails: (orderId: string) => void;
  onAcceptAvailableOrder: (order: Order) => Promise<void>;
  onRequestRejectOrder: (order: Order) => void;
}

export const CourierHomeTab: React.FC<CourierHomeTabProps> = ({
  isOffline,
  financialSummary,
  currentOrder,
  availableOrders,
  actionLoadingOrderId,
  onStartPickup,
  onOpenOrderDetails,
  onAcceptAvailableOrder,
  onRequestRejectOrder,
}) => {
  const renderCurrentOrderCard = () => {
    if (!currentOrder) {
      return (
        <div className="bg-white rounded-[18px] p-6 border border-[#E6EBE8] text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-[#F2F7F4] text-[#0B6B4C] flex items-center justify-center mx-auto">
            <Bike className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-[#17231E]">مفيش طلب في إيدك دلوقتي</h3>
          <p className="text-base text-[#5E6D66]">
            {isOffline
              ? 'فعّل وضع «متاح» من فوق عشان تبدأ تستلم الطلبات الجديدة.'
              : 'اختار طلب من الطلبات القريبة تحت أو استنى إشعار الطلب الجديد.'}
          </p>
        </div>
      );
    }

    const prepaid = isOrderPrepaid(currentOrder);
    const isOutForDelivery = currentOrder.status === 'out_for_delivery';
    const addressText = getOrderAddressText(currentOrder);
    const isBusy = actionLoadingOrderId === currentOrder.id;

    return (
      <div className="bg-white rounded-[18px] p-5 sm:p-6 border-2 border-[#0B6B4C] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-[#E8F5EF] text-[#0B6B4C] text-sm font-extrabold">
              الطلب اللي في إيدك دلوقتي
            </span>
          </div>
          <span className="text-sm font-extrabold px-3 py-1 rounded-[10px] bg-[#17231E] text-white">
            طلب {currentOrder.orderNumber}
          </span>
        </div>

        <div className="space-y-2.5 text-base">
          <div className="flex items-center gap-2 font-extrabold text-[#17231E]">
            <Store className="w-5 h-5 text-[#0B6B4C] shrink-0" />
            <span>من: {currentOrder.storeName}</span>
          </div>
          <div className="flex items-start gap-2 text-[#33413B]">
            <MapPin className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
            <span>إلى: {currentOrder.customerName} — {addressText}</span>
          </div>
          <div className="p-3.5 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8] flex items-center justify-between gap-2">
            <span className="font-bold text-[#4A5A52]">
              {prepaid ? 'الدفع: مدفوع مسبقاً' : 'المبلغ المطلوب تحصيله كاش'}
            </span>
            <span className="text-lg font-extrabold text-[#0B6B4C]">
              {prepaid ? 'خالص الدفع' : `${currentOrder.total} ج.م`}
            </span>
          </div>
        </div>

        {/* ONE primary button for the exact next step */}
        {isOutForDelivery ? (
          <button
            type="button"
            onClick={() => onOpenOrderDetails(currentOrder.id)}
            className="w-full min-h-[54px] px-5 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] text-white text-lg font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Navigation className="w-5 h-5" />
            <span>فتح تفاصيل التسليم وإنهاء الطلب</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onStartPickup(currentOrder)}
            className="w-full min-h-[54px] px-5 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:opacity-60 text-white text-lg font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Bike className="w-5 h-5" />
            <span>{isBusy ? 'جاري التحديث...' : 'استلمت الطلب ورايح للعميل'}</span>
          </button>
        )}

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => onOpenOrderDetails(currentOrder.id)}
            className="text-sm font-bold text-[#0B6B4C] hover:underline cursor-pointer"
          >
            عرض التفاصيل والخريطة
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRequestRejectOrder(currentOrder)}
            className="text-sm font-bold text-[#B91C1C] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>رفض الطلب</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Today's Earnings & Completed Count */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] space-y-1.5">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#5E6D66]">
            <Wallet className="w-5 h-5 text-[#0B6B4C]" />
            <span>أرباح النهاردة</span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#17231E]">
            {financialSummary.todayEarnings} <span className="text-base font-bold text-[#0B6B4C]">ج.م</span>
          </div>
        </div>

        <div className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] space-y-1.5">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#5E6D66]">
            <CheckCircle2 className="w-5 h-5 text-[#0B6B4C]" />
            <span>الطلبات المخلّصة النهاردة</span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#17231E]">
            {financialSummary.todayCount} <span className="text-base font-bold text-[#5E6D66]">طلب</span>
          </div>
        </div>
      </div>

      {/* Current Active Order */}
      {renderCurrentOrderCard()}

      {/* Nearby Available Orders (Strictly hidden when Offline / مش متاح) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#17231E] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#0B6B4C]" />
            <span>الطلبات القريبة المتاحة</span>
          </h3>
          {!isOffline && (
            <span className="text-sm font-bold text-[#5E6D66]">
              {availableOrders.length} متاح
            </span>
          )}
        </div>

        {isOffline ? (
          <div className="bg-[#FDF2F2] rounded-[18px] p-6 border border-[#F5C6C6] text-center space-y-2">
            <PowerOff className="w-9 h-9 text-[#B91C1C] mx-auto" />
            <div className="text-lg font-extrabold text-[#991B1B]">
              أنت الآن في وضع «مش متاح»
            </div>
            <p className="text-base text-[#7F1D1D]">
              مش هيوصلك أي طلبات جديدة وأنت مش متاح — حوّل حالتك إلى «متاح» وقت ما تحب تشتغل.
            </p>
          </div>
        ) : availableOrders.length === 0 ? (
          <div className="bg-white rounded-[18px] p-6 border border-dashed border-[#DCE3DF] text-center space-y-1.5">
            <p className="text-base font-bold text-[#17231E]">
              مفيش طلبات جديدة قريبة في اللحظة دي
            </p>
            <p className="text-sm text-[#5E6D66]">
              أول ما مطعم يجهز طلب قريب منك هيظهر هنا ويوصلك تنبيه فوراً.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {availableOrders.map(({ order, distanceMeters, targetLabel }) => {
              const prepaid = isOrderPrepaid(order);
              const isBusy = actionLoadingOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-[18px] p-4 sm:p-5 border border-[#E6EBE8] space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="text-lg font-extrabold text-[#17231E]">
                        {order.storeName}
                      </div>
                      <div className="text-sm font-bold text-[#0B6B4C]">
                        يبعد عنك: {formatDistanceArabic(distanceMeters)}
                      </div>
                    </div>

                    <div className="text-left">
                      <div className="text-base font-extrabold text-[#17231E]">
                        {order.deliveryFee || 15} ج.م توصيل
                      </div>
                      <div className="text-xs font-bold text-[#5E6D66]">
                        {prepaid ? 'مدفوع مسبقاً' : `تحصيل ${order.total} ج.م`}
                      </div>
                    </div>
                  </div>

                  <div className="text-base text-[#4A5A52] flex items-start gap-2">
                    <MapPin className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
                    <span>{getOrderAddressText(order) || targetLabel}</span>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAcceptAvailableOrder(order)}
                      className="flex-1 min-h-[48px] px-4 py-3 rounded-[12px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:opacity-60 text-white text-base font-extrabold cursor-pointer transition-colors"
                    >
                      {isBusy ? 'جاري الاستلام...' : 'استلام الطلب'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestRejectOrder(order)}
                      className="min-h-[48px] px-4 py-3 rounded-[12px] bg-[#FDF2F2] hover:bg-[#FDE8E8] text-[#B91C1C] text-base font-bold cursor-pointer transition-colors"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
