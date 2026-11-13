import React from 'react';
import {
  Bike,
  MapPin,
  Phone,
  CheckCircle2,
  Package,
  Store,
  User,
  MessageCircle,
  Sparkles,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import { DeliveryCourier, Order } from '../../types';
import {
  assignCourierToOrder,
  completeOrderByCourier,
} from '../../services/courierService';
import {
  getOrderDeliveryPin,
  isOrderPrepaid,
} from '../../services/orderService';

interface CourierOrdersSectionProps {
  activeCourier: DeliveryCourier;
  myActiveOrders: Order[];
  availableOrdersToClaim: Order[];
  actionLoadingOrderId: string | null;
  setActionLoadingOrderId: (id: string | null) => void;
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  pinInputs: Record<string, string>;
  setPinInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  pinErrors: Record<string, string>;
  setPinErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

export const CourierOrdersSection: React.FC<CourierOrdersSectionProps> = ({
  activeCourier,
  myActiveOrders,
  availableOrdersToClaim,
  actionLoadingOrderId,
  setActionLoadingOrderId,
  setOrders,
  pinInputs,
  setPinInputs,
  pinErrors,
  setPinErrors,
}) => {
  return (
    <>
      {/* Section 1: My Active Assigned Orders */}
      <div className="bg-white rounded-[14px] p-5 sm:p-6 border border-sand space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-sand pb-3">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-brand" />
            <h3 className="text-base font-bold text-ink">
              مهام التوصيل المسندة إلى {activeCourier.name} ({myActiveOrders.length})
            </h3>
          </div>
          <span className="text-xs font-bold text-ink-muted">
            تتحدث تلقائياً فور إسناد الإدارة لأي طلب جديد
          </span>
        </div>

        {myActiveOrders.length === 0 ? (
          <div className="py-10 text-center space-y-2 bg-paper rounded-[14px] border border-dashed border-sand">
            <Bike className="w-10 h-10 text-ink-muted mx-auto" />
            <p className="text-sm font-bold text-ink">
              لا توجد طلبات قيد التوصيل مسندة إليك في هذه اللحظة
            </p>
            <p className="text-xs text-ink-muted">
              يمكنك استلام أي طلب جاهز من القائمة بالأسفل أو انتظار توجيه الإدارة
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myActiveOrders.map((ord) => {
              const addressText =
                typeof ord.deliveryAddress === 'string'
                  ? ord.deliveryAddress
                  : `${ord.deliveryAddress.district} - ${ord.deliveryAddress.street} ${
                      ord.deliveryAddress.building ? `(${ord.deliveryAddress.building})` : ''
                    }`;

              const expectedPin = getOrderDeliveryPin(ord);
              const prepaid = isOrderPrepaid(ord);
              const enteredPin = (pinInputs[ord.id] || '').trim();
              const pinError = pinErrors[ord.id];

              return (
                <div
                  key={ord.id}
                  className="p-4 sm:p-5 rounded-[14px] border-2 border-brand bg-brand-light space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-ink text-white">
                        {ord.orderNumber}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-warning-light text-warning border border-sand">
                        {ord.status === 'out_for_delivery'
                          ? '🛵 جاري التوصيل للعميل'
                          : '📦 جاهز للاستلام والانطلاق'}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-ink">
                        <Store className="w-4 h-4 text-brand shrink-0" />
                        <span>الاستلام من: {ord.storeName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-bold text-ink">
                        <User className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>العميل: {ord.customerName}</span>
                        <span className="font-mono text-ink-muted">({ord.customerPhone})</span>
                      </div>
                      <div className="flex items-start gap-1.5 text-ink">
                        <MapPin className="w-4 h-4 text-hibiscus shrink-0 mt-0.5" />
                        <span>عنوان التسليم: {addressText}</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-[8px] bg-white border border-sand text-[13px] space-y-1">
                      {ord.items.map((item, i) => (
                        <div key={i} className="flex justify-between">
                          <span className="font-bold text-ink">
                            {item.quantity}× {item.productName}
                          </span>
                          <span className="text-ink-muted">{item.totalPrice} ج.م</span>
                        </div>
                      ))}
                      <div className="pt-1.5 border-t border-sand flex justify-between font-bold text-xs text-brand">
                        <span>
                          {prepaid
                            ? 'حالة الدفع (طلب مدفوع مسبقاً 🔒):'
                            : 'الإجمالي المطلوب تحصيله نقداً:'}
                        </span>
                        <span>
                          {prepaid ? `${ord.total} ج.م (خالص الدفع)` : `${ord.total} ج.م`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Courier Action Buttons */}
                  <div className="space-y-2.5 pt-2">
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={`tel:${ord.customerPhone}`}
                        className="py-2 px-3 rounded-[8px] bg-white hover:bg-paper text-ink border border-sand text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-brand" />
                        <span>اتصال بالعميل</span>
                      </a>
                      <a
                        href={`https://wa.me/2${ord.customerPhone.replace(/^0/, '0')}?text=${encodeURIComponent(
                          `مرحباً أستاذ ${ord.customerName}، معك ${activeCourier.name} مندوب أوردرك فاقوس بخصوص طلبك رقم ${ord.orderNumber}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-[8px] bg-white hover:bg-paper text-ink border border-sand text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-brand" />
                        <span>واتساب العميل</span>
                      </a>
                    </div>

                    {ord.status !== 'out_for_delivery' ? (
                      <button
                        disabled={actionLoadingOrderId === ord.id}
                        onClick={async () => {
                          setActionLoadingOrderId(ord.id);
                          try {
                            const updated = await assignCourierToOrder(ord, activeCourier, true);
                            if (updated) {
                              setOrders((prev) =>
                                prev.map((o) => (o.id === ord.id ? updated : o))
                              );
                            }
                          } finally {
                            setActionLoadingOrderId(null);
                          }
                        }}
                        className="w-full py-3 px-4 rounded-[8px] bg-warning hover:bg-warning text-ink font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Bike className="w-4 h-4" />
                        <span>استلمت الطلب من المتجر — انطلقت للعميل الآن 🛵</span>
                      </button>
                    ) : (
                      <div className="space-y-2 p-3 rounded-[14px] bg-white border-2 border-brand shadow-2xs">
                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                          <label className="text-[13px] font-bold text-ink flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-warning" />
                            <span>
                              {prepaid
                                ? 'أدخل كود تأكيد الاستلام من العميل (4 أرقام - إلزامي):'
                                : 'كود تأكيد الاستلام من العميل (4 أرقام):'}
                            </span>
                          </label>
                          {expectedPin && expectedPin !== '••••' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPinInputs((prev) => ({ ...prev, [ord.id]: expectedPin }));
                                setPinErrors((prev) => ({ ...prev, [ord.id]: '' }));
                              }}
                              className="text-[13px] font-bold text-brand hover:text-brand bg-brand-light px-2 py-0.5 rounded-lg border border-brand transition-colors cursor-pointer"
                            >
                              تعبئة كود العميل ({expectedPin})
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={enteredPin}
                            onChange={(e) => {
                              const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setPinInputs((prev) => ({ ...prev, [ord.id]: digitsOnly }));
                              if (pinErrors[ord.id]) {
                                setPinErrors((prev) => ({ ...prev, [ord.id]: '' }));
                              }
                            }}
                            placeholder="مثال: 4829"
                            dir="ltr"
                            className="w-28 px-3 py-2 text-center font-mono text-sm font-bold tracking-[0.25em] rounded-[8px] border-2 border-sand focus:outline-none focus:border-brand bg-paper text-ink"
                          />

                          <button
                            disabled={actionLoadingOrderId === ord.id}
                            onClick={async () => {
                              if (enteredPin.length !== 4) {
                                setPinErrors((prev) => ({
                                  ...prev,
                                  [ord.id]:
                                    'يرجى إدخال كود تأكيد الاستلام المكون من 4 أرقام من شاشة العميل.',
                                }));
                                return;
                              }
                              setActionLoadingOrderId(ord.id);
                              try {
                                const updated = await completeOrderByCourier(
                                  ord,
                                  activeCourier,
                                  enteredPin
                                );
                                if (updated) {
                                  setOrders((prev) =>
                                    prev.map((o) => (o.id === ord.id ? updated : o))
                                  );
                                }
                              } catch (err: unknown) {
                                const msg =
                                  err instanceof Error
                                    ? err.message
                                    : 'كود تأكيد الاستلام غير مطابق للكود الظاهر لدى العميل!';
                                setPinErrors((prev) => ({ ...prev, [ord.id]: msg }));
                              } finally {
                                setActionLoadingOrderId(null);
                              }
                            }}
                            className="flex-1 py-2.5 px-3 rounded-[8px] bg-brand hover:bg-brand text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>تأكيد الكود وتسليم الطلب ✅</span>
                          </button>
                        </div>

                        {pinError && (
                          <div className="p-2 rounded-[8px] bg-hibiscus-light border border-hibiscus text-[13px] font-bold text-hibiscus flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 text-hibiscus shrink-0" />
                            <span>{pinError}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Unassigned Orders Ready for Courier Pickup */}
      {availableOrdersToClaim.length > 0 && (
        <div className="bg-white rounded-[14px] p-5 sm:p-6 border border-sand space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-bold text-ink flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-warning" />
              <span>
                طلبات جاهزة في المتاجر بانتظار استلام كابتن ({availableOrdersToClaim.length})
              </span>
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {availableOrdersToClaim.map((ord) => (
              <div
                key={ord.id}
                className="p-4 rounded-[14px] border border-sand bg-paper flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand">
                      {ord.orderNumber}
                    </span>
                    <span className="text-xs font-bold text-ink">{ord.storeName}</span>
                  </div>
                  <div className="text-[13px] text-ink-muted">
                    العميل: {ord.customerName} • الإجمالي: {ord.total} ج.م
                  </div>
                </div>

                <button
                  disabled={actionLoadingOrderId === ord.id}
                  onClick={async () => {
                    setActionLoadingOrderId(ord.id);
                    try {
                      const updated = await assignCourierToOrder(ord, activeCourier, true);
                      if (updated) {
                        setOrders((prev) =>
                          prev.map((o) => (o.id === ord.id ? updated : o))
                        );
                      }
                    } finally {
                      setActionLoadingOrderId(null);
                    }
                  }}
                  className="px-3.5 py-2 rounded-[8px] bg-brand hover:bg-brand text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Bike className="w-3.5 h-3.5" />
                  <span>استلام وتوصيل الطلب</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
