import React, { useState } from 'react';
import {
  MapPin,
  Phone,
  User,
  ArrowRight,
  Banknote,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import {
  createOrder,
  generateOrderNumber,
  normalizeEgyptianPhone,
} from '../services/orderService';
import { calculateOrderCashback } from '../services/walletService';
import { CustomerGpsLocation, Order } from '../types';
import { KitchenOrderTicket } from '../components/KitchenOrderTicket';
import { ConsentGeolocationCard } from '../components/ConsentGeolocationCard';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';
import { useInputFocusScroll, useVisualViewport } from '../hooks/useVisualViewport';
import { roundCurrencyEgp } from '../../shared';

interface CheckoutPageProps {
  onBack: () => void;
  onOrderSuccess: (order: Order) => void;
  onOpenAuth?: () => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  onBack,
  onOrderSuccess,
  onOpenAuth: _onOpenAuth,
}) => {
  const {
    items,
    currentStore,
    storesInCart,
    storeId,
    storeName,
    originalSubtotal,
    subtotal,
    promotionSavings,
    discount,
    appliedDiscountsSummary,
    clearCart,
  } = useCart();
  const { currentUser, userProfile, updateProfileDetails } = useAuth();
  const { selectedLocation, setIsLocationModalOpen } = useLocation();
  const { keyboardHeight } = useVisualViewport();
  const handleInputFocus = useInputFocusScroll();
  const savedGuest = React.useMemo(() => getSavedGuestContact(), []);

  const [customerName, setCustomerName] = useState(
    userProfile?.displayName || savedGuest.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    userProfile?.phoneNumber || savedGuest.phone || ''
  );
  const [detailedAddress, setDetailedAddress] = useState(
    selectedLocation?.detailedAddress || savedGuest.detailedAddress || ''
  );
  const [gpsLocation, setGpsLocation] = useState<CustomerGpsLocation | null>(null);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const isSubmittingRef = React.useRef(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (userProfile) {
      setCustomerName((prev) => prev || userProfile.displayName || '');
      setCustomerPhone((prev) => prev || userProfile.phoneNumber || '');
    }
  }, [userProfile]);

  React.useEffect(() => {
    if (selectedLocation?.detailedAddress) {
      setDetailedAddress((prev) => prev || selectedLocation.detailedAddress || '');
    }
  }, [selectedLocation]);

  const remainingToPay = Math.max(0, subtotal - discount);
  const expectedCashback = calculateOrderCashback(subtotal);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || submitting) return;
    setError(null);

    if (items.length === 0 || !storeId) {
      setError('السلة فارغة حالياً');
      return;
    }

    const storeBelowMin = storesInCart.find(
      (s) => s.minOrder > 0 && s.subtotal < s.minOrder
    );
    if (storeBelowMin) {
      setError(
        `الحد الأدنى للطلب من "${storeBelowMin.name}" هو ${storeBelowMin.minOrder} ج.م (إجمالي سلتك منه حالياً ${storeBelowMin.subtotal} ج.م)`
      );
      return;
    } else if (
      currentStore &&
      currentStore.minOrder > 0 &&
      subtotal < currentStore.minOrder
    ) {
      setError(
        `الحد الأدنى للطلب من "${currentStore.name}" هو ${currentStore.minOrder} ج.م`
      );
      return;
    }

    if ( customerName.trim().length < 2 ) {
      setError('يرجى إدخال الاسم الكامل (حرفين على الأقل)');
      return;
    }

    const cleanPhone = normalizeEgyptianPhone(customerPhone);
    const phoneRegex = /^01[0125][0-9]{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      setError('يرجى إدخال رقم موبايل مصري صحيح مكون من 11 رقم (يبدأ بـ 010 أو 011 أو 012 أو 015)');
      return;
    }

    if (detailedAddress.trim().length < 5) {
      setError('يرجى كتابة العنوان بالتفصيل في فاقوس (5 أحرف على الأقل) لتسهيل وصول الطلب');
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      saveGuestContact({
        name: customerName.trim(),
        phone: cleanPhone,
        detailedAddress: detailedAddress.trim(),
      });
      if (currentUser) {
        updateProfileDetails({
          displayName: customerName.trim(),
          phoneNumber: cleanPhone,
        }).catch(() => {});
      }

      const locationDistrict =
        selectedLocation?.district || selectedLocation?.area || 'فاقوس';
      const fullAddress = `${locationDistrict} - ${detailedAddress.trim()}`;
      const orderId = `order-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const orderNumber = generateOrderNumber();

      const mappedOrderItems = items.map((it) => {
        const lineSavings = it.discountSavingsPerUnit
          ? roundCurrencyEgp(it.discountSavingsPerUnit * it.quantity)
          : undefined;
        return {
          productId: it.product.id,
          productName: it.product.name,
          quantity: it.quantity,
          originalUnitPrice: it.originalUnitPrice ?? it.unitPrice,
          unitPrice: it.unitPrice,
          totalPrice: it.totalPrice,
          ...(it.discountPercent ? { discountPercent: it.discountPercent } : {}),
          ...(lineSavings ? { discountAmount: lineSavings } : {}),
          ...(it.appliedDiscountId ? { appliedDiscountId: it.appliedDiscountId } : {}),
          ...(it.appliedDiscountTitle ? { appliedDiscountTitle: it.appliedDiscountTitle } : {}),
          storeId: it.store?.id || it.product.storeId,
          storeName: it.store?.name,
          selectedOptions: it.selectedOptions,
          selectedOptionsSummary:
            it.selectedOptions && it.selectedOptions.length > 0
              ? it.selectedOptions.map((o) => `${o.groupName}: ${o.itemName}`).join('، ')
              : undefined,
          customerNotes: it.customerNotes,
          product: it.product,
        };
      });

      const createdOrder = await createOrder({
        id: orderId,
        orderNumber,
        customerId: currentUser?.uid || `guest-${cleanPhone}`,
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        deliveryAddress: fullAddress,
        deliveryCoordinates: gpsLocation?.consentGranted ? gpsLocation : undefined,
        storeId,
        storeName: storeName || 'متجر أوردرك',
        items: mappedOrderItems,
        originalSubtotal,
        subtotal,
        deliveryFee: 0,
        deliveryFeeSetByAdmin: false,
        promotionSavings,
        discount,
        appliedDiscountsSummary,
        cashbackAmount: expectedCashback,
        total: remainingToPay,
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        status: 'new',
        notes: notes.trim() || undefined,
      });

      clearCart();
      onOrderSuccess(createdOrder);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى');
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 text-center">
        <div className="bg-white rounded-[14px] p-8 border border-sand">
          <h1 className="text-[20px] font-bold text-ink mb-2">السلة فارغة</h1>
          <p className="text-[15px] text-ink-muted mb-6">
            أضف منتجات من المحلات المفتوحة في فاقوس لإصدار تذكرة طلبك.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-6 min-h-[44px] bg-brand text-white font-semibold rounded-[8px] text-[15px]"
          >
            تصفّح المحلات المفتوحة
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="max-w-[1140px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-32"
      style={keyboardHeight > 0 ? { paddingBottom: `${keyboardHeight + 120}px` } : undefined}
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-[15px] font-semibold text-ink mb-4 min-h-[44px] px-3 rounded-[8px] bg-white border border-sand"
      >
        <ArrowRight className="w-4 h-4" />
        <span>العودة للمتجر</span>
      </button>

      <h1 className="font-display text-[26px] sm:text-[34px] text-ink mb-5">
        تأكيد تذكرة الطلب
      </h1>

      {error && (
        <div
          id="checkout-error-banner"
          role="alert"
          aria-live="assertive"
          className="mb-5 p-4 bg-hibiscus-light border border-hibiscus/30 rounded-[14px] flex items-start gap-2.5 text-[15px] text-hibiscus"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handlePlaceOrder}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Start Column: Customer Info, Address, and Payment */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Delivery Address & Contact */}
          <section
            aria-labelledby="checkout-address-heading"
            className="bg-white rounded-[14px] p-5 border border-sand space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-sand">
              <h2
                id="checkout-address-heading"
                className="text-[17px] font-bold text-ink flex items-center gap-2"
              >
                <MapPin className="w-5 h-5 text-brand" />
                <span>بيانات المستلم والعنوان</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                className="text-[13px] font-semibold text-brand underline underline-offset-4 min-h-[44px] px-2"
              >
                تغيير المنطقة ({selectedLocation.district || selectedLocation.area})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="checkout-name-input"
                  className="text-[13px] font-semibold text-ink block mb-1.5"
                >
                  الاسم الكامل
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="checkout-name-input"
                    type="text"
                    autoComplete="name"
                    required
                    aria-describedby={error ? 'checkout-error-banner' : undefined}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="أحمد محمد"
                    className="w-full ps-10 pe-3.5 min-h-[44px] bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink focus:outline-none focus:border-brand scroll-mb-32"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-phone-input"
                  className="text-[13px] font-semibold text-ink block mb-1.5"
                >
                  رقم الموبايل للتوصيل
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="checkout-phone-input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    required
                    aria-describedby={error ? 'checkout-error-banner' : undefined}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="01012345678"
                    className="w-full ps-10 pe-3.5 min-h-[44px] bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink text-end font-mono focus:outline-none focus:border-brand scroll-mb-32"
                  />
                </div>
              </div>
            </div>

            <ConsentGeolocationCard
              gpsLocation={gpsLocation}
              onGpsLocationChange={setGpsLocation}
              onResolvedAddress={(readable) => {
                setDetailedAddress(readable);
              }}
            />

            <div>
              <label
                htmlFor="checkout-address-input"
                className="text-[13px] font-semibold text-ink block mb-1.5"
              >
                العنوان بالتفصيل في ({selectedLocation.district || selectedLocation.area})
              </label>
              <textarea
                id="checkout-address-input"
                rows={2}
                required
                aria-describedby={error ? 'checkout-error-banner' : undefined}
                value={detailedAddress}
                onChange={(e) => setDetailedAddress(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="اسم الشارع، رقم العمارة، الدور، أو علامة مميزة"
                className="w-full p-3.5 bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink focus:outline-none focus:border-brand resize-none scroll-mb-32"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-notes-input"
                className="text-[13px] font-semibold text-ink block mb-1.5"
              >
                ملاحظات للمتجر أو التوصيل (اختياري)
              </label>
              <input
                id="checkout-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: بدون بصل، رن الجرس مرة واحدة..."
                className="w-full px-3.5 min-h-[44px] bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink focus:outline-none focus:border-brand scroll-mb-32"
              />
            </div>
          </section>

          {/* 2. Payment Method: Cash on Delivery Only */}
          <section
            aria-labelledby="checkout-payment-heading"
            className="bg-white rounded-[14px] p-5 border border-sand space-y-4"
          >
            <h2
              id="checkout-payment-heading"
              className="text-[17px] font-bold text-ink pb-3 border-b border-sand flex items-center gap-2"
            >
              <Banknote className="w-5 h-5 text-brand" />
              <span>طريقة الدفع</span>
            </h2>

            <div className="p-4 rounded-[8px] border bg-brand-light border-brand text-ink flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Banknote className="w-5 h-5 text-brand shrink-0" />
                <div>
                  <div className="text-[15px] font-bold">الدفع كاش عند الاستلام فقط</div>
                  <div className="text-[13px] text-ink-muted">
                    يتم سداد إجمالي الفاتورة نقداً عند استلام الطلب
                  </div>
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-brand shrink-0" />
            </div>
          </section>
        </div>

        {/* End Column: Signature Kitchen Order Ticket + Confirm Action */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-3.5 rounded-[12px] bg-brand-light border border-brand/30 text-[13px] font-semibold text-brand flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              سعر التوصيل يُحدد بواسطة الإدارة ويظهر لك فور تأكيد الطلب وقبل التجهيز.
            </span>
          </div>

          {promotionSavings > 0 && (
            <div className="p-3.5 rounded-[12px] bg-hibiscus-light border border-hibiscus/25 text-[13px] font-bold text-hibiscus flex items-center justify-between gap-2">
              <span>وفّرت على هذا الطلب بفضل الخصومات النشطة</span>
              <span className="tabular-nums">-{promotionSavings} ج.م</span>
            </div>
          )}

          <KitchenOrderTicket
            mode="checkout"
            order={{
              storeName: storeName || 'متجر أوردرك فاقوس',
              items: items.map((it) => ({
                productId: it.product.id,
                productName: it.product.name,
                quantity: it.quantity,
                originalUnitPrice: it.originalUnitPrice,
                unitPrice: it.unitPrice,
                totalPrice: it.totalPrice,
                discountPercent: it.discountPercent,
                discountAmount: it.discountSavingsPerUnit
                  ? roundCurrencyEgp(it.discountSavingsPerUnit * it.quantity)
                  : undefined,
                appliedDiscountId: it.appliedDiscountId,
                appliedDiscountTitle: it.appliedDiscountTitle,
                selectedOptions: it.selectedOptions,
                customerNotes: it.customerNotes,
                product: it.product,
              })),
              originalSubtotal,
              subtotal,
              deliveryFee: 0,
              deliveryFeeSetByAdmin: false,
              promotionSavings,
              discount,
              appliedDiscountsSummary,
              total: remainingToPay,
              customerPhone: customerPhone || undefined,
              deliveryAddress: detailedAddress
                ? `${selectedLocation.district || selectedLocation.area || 'فاقوس'} - ${detailedAddress}`
                : selectedLocation.district || selectedLocation.area || 'فاقوس',
            }}
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] bg-brand active:bg-brand-deep text-white font-bold text-[17px] rounded-[8px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {submitting ? 'جارٍ طباعة وتأكيد التذكرة...' : `أكّد الطلب (${remainingToPay} ج.م للمنتجات)`}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
