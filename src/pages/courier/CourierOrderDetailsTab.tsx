import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { DeliveryCourier, Order } from '../../types';
import {
  DeliveryGeofenceEvaluation,
  formatDistanceArabic,
  getOrderAddressText,
} from '../../utils/geofence';
import { FAQOUS_ZONES, coordsToFaqousMapXY } from '../../services/courierService';
import { isOrderPrepaid } from '../../services/orderService';

interface CourierOrderDetailsTabProps {
  activeCourier: DeliveryCourier;
  order: Order | null;
  geofence: DeliveryGeofenceEvaluation | null;
  pinValue: string;
  pinError?: string;
  locatingOnce: boolean;
  gpsStatusMessage: string | null;
  actionLoadingOrderId: string | null;
  onPinChange: (orderId: string, pin: string) => void;
  onCaptureCurrentLocation: () => void;
  onStartPickup: (order: Order) => Promise<void>;
  onCompleteOrder: (order: Order, pin: string) => Promise<void>;
  onBackToHome: () => void;
}

export const CourierOrderDetailsTab: React.FC<CourierOrderDetailsTabProps> = ({
  activeCourier,
  order,
  geofence,
  pinValue,
  pinError,
  locatingOnce,
  gpsStatusMessage,
  actionLoadingOrderId,
  onPinChange,
  onCaptureCurrentLocation,
  onStartPickup,
  onCompleteOrder,
  onBackToHome,
}) => {
  if (!order || !geofence) {
    return (
      <div className="bg-white rounded-[18px] p-8 border border-[#E6EBE8] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-[#F2F7F4] text-[#0B6B4C] flex items-center justify-center mx-auto">
          <MapPin className="w-8 h-8" />
        </div>
        <h3 className="text-xl font-extrabold text-[#17231E]">مفيش طلب مفتوح حالياً</h3>
        <p className="text-base text-[#5E6D66]">
          استلم طلب من الشاشة الرئيسية عشان تظهر هنا كل تفاصيل العميل والخريطة وكود التسليم.
        </p>
        <button
          type="button"
          onClick={onBackToHome}
          className="w-full max-w-xs mx-auto min-h-[52px] px-6 py-3 rounded-[14px] bg-[#0B6B4C] text-white text-base font-extrabold cursor-pointer"
        >
          الرجوع للشاشة الرئيسية
        </button>
      </div>
    );
  }

  const addressText = getOrderAddressText(order);
  const prepaid = isOrderPrepaid(order);
  const isOutForDelivery = order.status === 'out_for_delivery';
  const isBusy = actionLoadingOrderId === order.id;

  const customerMapPos = coordsToFaqousMapXY(geofence.targetLat, geofence.targetLng);
  const courierMapPos = coordsToFaqousMapXY(activeCourier.latitude, activeCourier.longitude);
  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${geofence.targetLat},${geofence.targetLng}`;

  const canDeliver = isOutForDelivery && geofence.withinRange && pinValue.trim().length === 4;

  return (
    <div className="space-y-4">
      {/* Header Badge */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="text-sm font-bold text-[#5E6D66]">رقم الطلب</div>
            <div className="text-xl font-extrabold text-[#17231E]">{order.orderNumber}</div>
          </div>
          <span className="px-3.5 py-1.5 rounded-full bg-[#E8F5EF] text-[#0B6B4C] text-sm font-extrabold">
            {isOutForDelivery ? 'في الطريق للعميل' : 'جاهز للاستلام من المطعم'}
          </span>
        </div>

        <div className="p-3.5 rounded-[14px] bg-[#F8FAF9] border border-[#E6EBE8] flex items-center gap-2.5 text-base font-bold text-[#17231E]">
          <Store className="w-5 h-5 text-[#0B6B4C] shrink-0" />
          <span>المطعم: {order.storeName}</span>
        </div>
      </div>

      {/* Customer & Call Button */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <div className="text-sm font-bold text-[#5E6D66]">بيانات العميل</div>
            <div className="text-xl font-extrabold text-[#17231E] flex items-center gap-2">
              <User className="w-5 h-5 text-[#0B6B4C]" />
              <span>{order.customerName}</span>
            </div>
            <div className="text-base font-bold text-[#33413B]">{order.customerPhone}</div>
          </div>

          <a
            href={`tel:${order.customerPhone}`}
            className="min-h-[48px] px-5 py-3 rounded-[14px] bg-[#E8F5EF] hover:bg-[#D5ECE1] text-[#0B6B4C] text-base font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Phone className="w-5 h-5" />
            <span>اتصال بالعميل</span>
          </a>
        </div>

        <div className="pt-3 border-t border-[#F0F3F1] space-y-2">
          <div className="text-sm font-bold text-[#5E6D66]">عنوان التسليم</div>
          <div className="text-base font-bold text-[#17231E] flex items-start gap-2 leading-relaxed">
            <MapPin className="w-5 h-5 text-[#C2410C] shrink-0 mt-1" />
            <span>{addressText}</span>
          </div>
          {order.notes && (
            <div className="p-3 rounded-[12px] bg-[#FFF8EB] border border-[#F5DDA8] text-sm font-bold text-[#855A10]">
              ملاحظة العميل: {order.notes}
            </div>
          )}
        </div>
      </div>

      {/* Mini Map & Geofence Range */}
      <div className="bg-white rounded-[18px] overflow-hidden border border-[#E6EBE8]">
        <div className="p-4 border-b border-[#E6EBE8] flex items-center justify-between gap-2 flex-wrap bg-[#F8FAF9]">
          <div className="flex items-center gap-2 text-base font-extrabold text-[#17231E]">
            <Navigation className="w-5 h-5 text-[#0B6B4C]" />
            <span>خريطة عنوان العميل</span>
          </div>
          <a
            href={googleMapsDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-extrabold text-[#0B6B4C] hover:underline inline-flex items-center gap-1"
          >
            <ExternalLink className="w-4 h-4" />
            <span>فتح في خرائط جوجل</span>
          </a>
        </div>

        {/* Pure Arabic Interactive SVG Mini Map */}
        <div className="relative bg-[#EFF5F2] p-2">
          <svg
            viewBox="0 0 600 260"
            className="w-full h-48 rounded-[12px] bg-[#E6EFEA]"
            role="img"
            aria-label="خريطة مصغرة لموقع العميل والمندوب"
          >
            <defs>
              <pattern id="courierGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#D3E2DA"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="600" height="260" fill="url(#courierGrid)" />

            {/* Zone labels */}
            {FAQOUS_ZONES.slice(0, 5).map((z) => (
              <text
                key={z.id}
                x={z.svgX}
                y={Math.min(245, Math.max(20, z.svgY * 0.82))}
                textAnchor="middle"
                fontSize="11"
                fill="#6C7C74"
                fontWeight="700"
              >
                {z.name.split('-')[0]}
              </text>
            ))}

            {/* Path line between courier & customer */}
            <line
              x1={courierMapPos.x}
              y1={Math.min(230, Math.max(25, courierMapPos.y * 0.82))}
              x2={customerMapPos.x}
              y2={Math.min(230, Math.max(25, customerMapPos.y * 0.82))}
              stroke="#0B6B4C"
              strokeWidth="3"
              strokeDasharray="6 6"
            />

            {/* Geofence circle around customer */}
            <circle
              cx={customerMapPos.x}
              cy={Math.min(230, Math.max(25, customerMapPos.y * 0.82))}
              r="28"
              fill={geofence.withinRange ? 'rgba(11, 107, 76, 0.16)' : 'rgba(194, 65, 12, 0.14)'}
              stroke={geofence.withinRange ? '#0B6B4C' : '#C2410C'}
              strokeWidth="2"
            />

            {/* Customer Pin */}
            <g
              transform={`translate(${customerMapPos.x}, ${Math.min(
                230,
                Math.max(25, customerMapPos.y * 0.82)
              )})`}
            >
              <circle r="10" fill="#C2410C" stroke="#FFFFFF" strokeWidth="3" />
              <text
                y="-15"
                textAnchor="middle"
                fontSize="12"
                fontWeight="800"
                fill="#9A3412"
              >
                العميل
              </text>
            </g>

            {/* Courier Pin */}
            <g
              transform={`translate(${courierMapPos.x}, ${Math.min(
                230,
                Math.max(25, courierMapPos.y * 0.82)
              )})`}
            >
              <circle r="10" fill="#0B6B4C" stroke="#FFFFFF" strokeWidth="3" />
              <text
                y="24"
                textAnchor="middle"
                fontSize="12"
                fontWeight="800"
                fill="#0B6B4C"
              >
                موقعك
              </text>
            </g>
          </svg>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-base font-bold text-[#17231E]">
              المسافة للعنوان: {formatDistanceArabic(geofence.distanceMeters)}
            </div>
            <button
              type="button"
              disabled={locatingOnce}
              onClick={onCaptureCurrentLocation}
              className="min-h-[42px] px-4 py-2 rounded-[12px] bg-[#F2F7F4] hover:bg-[#E4EFE9] text-[#0B6B4C] text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{locatingOnce ? 'جاري التحديد...' : 'تحديث موقعي الآن'}</span>
            </button>
          </div>

          <div
            className={`p-3.5 rounded-[12px] text-sm font-bold flex items-start gap-2 ${
              geofence.withinRange
                ? 'bg-[#E8F5EF] text-[#0B6B4C] border border-[#B7DEC9]'
                : 'bg-[#FFF8EB] text-[#9A3412] border border-[#F5DDA8]'
            }`}
          >
            {geofence.withinRange ? (
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{geofence.statusMessageAr}</span>
          </div>

          {gpsStatusMessage && (
            <div className="text-sm font-bold text-[#5E6D66]">{gpsStatusMessage}</div>
          )}
        </div>
      </div>

      {/* Items List */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-3">
        <h3 className="text-lg font-extrabold text-[#17231E]">الأصناف المطلوبة</h3>
        <div className="divide-y divide-[#F0F3F1]">
          {order.items.map((item, idx) => (
            <div key={idx} className="py-2.5 flex items-start justify-between gap-3 text-base">
              <div>
                <div className="font-bold text-[#17231E]">
                  {item.quantity} × {item.productName}
                </div>
                {item.selectedOptionsSummary && (
                  <div className="text-sm text-[#5E6D66]">{item.selectedOptionsSummary}</div>
                )}
              </div>
              <div className="font-extrabold text-[#17231E] shrink-0">
                {item.totalPrice} ج.م
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collection Banner: Cash vs Prepaid */}
      <div
        className={`rounded-[18px] p-5 border-2 flex items-center justify-between gap-3 flex-wrap ${
          prepaid
            ? 'bg-[#E8F5EF] border-[#0B6B4C] text-[#0B6B4C]'
            : 'bg-[#FFF8EB] border-[#D97706] text-[#92400E]'
        }`}
      >
        <div className="space-y-0.5">
          <div className="text-sm font-bold">
            {prepaid ? 'حالة التحصيل' : 'المبلغ المطلوب تحصيله كاش من العميل'}
          </div>
          <div className="text-lg font-extrabold">
            {prepaid
              ? 'الطلب مدفوع مسبقاً — لا تحصل أي مبلغ'
              : `حصّل ${order.total} جنيه مصري نقداً`}
          </div>
        </div>
        <div className="text-2xl font-extrabold">
          {prepaid ? 'مدفوع' : `${order.total} ج.م`}
        </div>
      </div>

      {/* Delivery Code & ONE Primary Action Button */}
      <div className="bg-white rounded-[18px] p-5 border border-[#E6EBE8] space-y-4">
        {!isOutForDelivery ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onStartPickup(order)}
            className="w-full min-h-[54px] px-6 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:opacity-60 text-white text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isBusy ? 'جاري التأكيد...' : 'استلمت الطلب ورايح للعميل'}</span>
          </button>
        ) : (
          <>
            <div className="space-y-2">
              <label
                htmlFor="courier-delivery-pin"
                className="flex items-center gap-2 text-base font-extrabold text-[#17231E]"
              >
                <KeyRound className="w-5 h-5 text-[#0B6B4C]" />
                <span>كود الاستلام من العميل (٤ أرقام)</span>
              </label>
              <input
                id="courier-delivery-pin"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={pinValue}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  onPinChange(order.id, digits);
                }}
                placeholder="• • • •"
                className="w-full py-3.5 px-4 text-center text-2xl font-extrabold tracking-[0.4em] rounded-[14px] border-2 border-[#DCE3DF] bg-[#F8FAF9] text-[#17231E] focus:outline-none focus:border-[#0B6B4C] focus:bg-white"
              />
            </div>

            {pinError && (
              <div className="p-3.5 rounded-[12px] bg-[#FDF2F2] border border-[#F5C6C6] text-sm font-bold text-[#B91C1C] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!canDeliver || isBusy}
              onClick={() => onCompleteOrder(order, pinValue)}
              className="w-full min-h-[56px] px-6 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed text-white text-lg font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-6 h-6" />
              <span>{isBusy ? 'جاري تسجيل التسليم...' : 'تم التسليم'}</span>
            </button>

            {!geofence.withinRange && (
              <p className="text-sm font-bold text-center text-[#9A3412]">
                زرار «تم التسليم» هيتفعّل أول ما توصل في نطاق عنوان العميل وتكتب كود الاستلام.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
