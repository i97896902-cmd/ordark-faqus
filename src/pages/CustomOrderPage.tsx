import React, { useState } from 'react';
import {
  Zap,
  Bike,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createOrder,
  normalizeEgyptianPhone,
  hasUserUsedFirstOrderFreeDelivery,
} from '../services/orderService';
import { CustomerGpsLocation, Order, PaymentMethod } from '../types';
import { FAQOUS_DELIVERY_PROMO, isFaqousDeliveryPromoActive } from '../../shared';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';
import { useInputFocusScroll, useVisualViewport } from '../hooks/useVisualViewport';
import { ConsentGeolocationCard } from '../components/ConsentGeolocationCard';

interface CustomOrderPageProps {
  onBackToHome: () => void;
  onOrderSuccess: (order: Order) => void;
  onOpenAuth: () => void;
}

const FACOUS_POPULAR_PLACES = [
  { name: 'صيدلية الطرشوبي / العزبي', category: 'أدوية ومستلزمات علاجية' },
  { name: 'حلويات توينكي / العبد', category: 'حلويات شرقية وتورت' },
  { name: 'سوق الخضار والفاكهة بالمنشية', category: 'خضار وفاكهة طازجة' },
  { name: 'مكتبة الفنون والنهضة', category: 'أدوات مكتبية وطباعة' },
  { name: 'محلات ألبان ومخبوزات المحطة', category: 'ألبان، أجبان، فطير' },
  { name: 'جزارة الأمانة بشارع الدروس', category: 'لحوم بلدي طازجة' },
];

export const CustomOrderPage: React.FC<CustomOrderPageProps> = ({
  onBackToHome: _onBackToHome,
  onOrderSuccess,
  onOpenAuth: _onOpenAuth,
}) => {
  const { userProfile, currentUser } = useAuth();
  const { keyboardHeight } = useVisualViewport();
  const handleInputFocus = useInputFocusScroll();
  const savedGuest = React.useMemo(() => getSavedGuestContact(), []);

  // Form states
  const [storePlaceName, setStorePlaceName] = useState('');
  const [storePlaceAddress, setStorePlaceAddress] = useState('فاقوس - ');
  const [itemsDescription, setItemsDescription] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState('100');
  const [deliveryArea, setDeliveryArea] = useState<'city' | 'village'>('city');
  const [recipientName, setRecipientName] = useState(
    userProfile?.displayName || savedGuest.name || ''
  );
  const [recipientPhone, setRecipientPhone] = useState(
    userProfile?.phoneNumber || savedGuest.phone || ''
  );
  const [dropoffAddress, setDropoffAddress] = useState(
    (userProfile?.addresses?.[0]?.street
      ? `${userProfile.addresses[0].district} - ${userProfile.addresses[0].street}`
      : '') || savedGuest.detailedAddress || ''
  );

  React.useEffect(() => {
    if (userProfile) {
      if (!recipientName && userProfile.displayName) setRecipientName(userProfile.displayName);
      if (!recipientPhone && userProfile.phoneNumber) setRecipientPhone(userProfile.phoneNumber);
      if (!dropoffAddress && userProfile.addresses?.[0]?.street) {
        setDropoffAddress(`${userProfile.addresses[0].district} - ${userProfile.addresses[0].street}`);
      }
    }
  }, [userProfile]);
  const [specialNotes, setSpecialNotes] = useState('');
  const [gpsLocation, setGpsLocation] = useState<CustomerGpsLocation | null>(null);
  const paymentMethod: PaymentMethod = 'cash_on_delivery';
  const [submitting, setSubmitting] = useState(false);
  const isSubmittingRef = React.useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEligibleForFirstOrderFreeDelivery = !hasUserUsedFirstOrderFreeDelivery(
    currentUser?.uid,
    recipientPhone || userProfile?.phoneNumber
  );

  const isTenEgpPromoActive = isFaqousDeliveryPromoActive();
  // Delivery fee logic: during 1-day promo, 10 EGP inside Faqous city; otherwise 0 EGP for first order, 15 EGP in city, 25 EGP in nearby villages
  const normalCityFee = 15;
  const baseDeliveryFee =
    deliveryArea === 'city'
      ? isTenEgpPromoActive
        ? FAQOUS_DELIVERY_PROMO.feeEgp
        : normalCityFee
      : 25;
  const deliveryFee =
    isTenEgpPromoActive && deliveryArea === 'city'
      ? FAQOUS_DELIVERY_PROMO.feeEgp
      : isEligibleForFirstOrderFreeDelivery
      ? 0
      : baseDeliveryFee;
  const parsedBudget = Math.max(0, parseFloat(estimatedBudget) || 0);
  const estimatedTotal = parsedBudget + deliveryFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || submitting) return;
    setErrorMessage(null);

    if (!itemsDescription.trim()) {
      setErrorMessage('من فضلك اكتب تفاصيل الأشياء أو المشتريات التي تريد أن يشتريها المندوب.');
      return;
    }

    if (!storePlaceName.trim()) {
      setErrorMessage('من فضلك حدد اسم المحل أو المكان المطلوب الشراء منه في فاقوس.');
      return;
    }

    if (parsedBudget < 10 || parsedBudget > 4950) {
      setErrorMessage('يرجى إدخال ميزانية تقريبية صحيحة للمشتريات بين 10 ج.م و 4950 ج.م.');
      return;
    }

    if (!dropoffAddress.trim() || dropoffAddress.trim().length < 5) {
      setErrorMessage('يرجى إدخال عنوان التوصيل بالتفصيل (5 أحرف على الأقل).');
      return;
    }

    const cleanPhone = normalizeEgyptianPhone(recipientPhone);
    if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
      setErrorMessage('من فضلك أدخل رقم موبايل مصري صحيح مكون من 11 رقم (يبدأ بـ 010 أو 011 أو 012 أو 015).');
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      const customerUid = currentUser?.uid || `guest-${cleanPhone}`;
      const budgetNum = parsedBudget || 100;
      const resolvedRecipientName =
        recipientName.trim().length >= 2 ? recipientName.trim() : 'عميل فاقوس';

      saveGuestContact({
        name: resolvedRecipientName,
        phone: cleanPhone,
        detailedAddress: dropoffAddress.trim(),
      });

      const formattedDeliveryAddress = `${
        deliveryArea === 'city' ? 'فاقوس - داخل مدينة فاقوس' : 'فاقوس - قرى ومراكز فاقوس'
      } - ${dropoffAddress.trim() || 'فاقوس'}`;

      const newOrder = await createOrder({
        customerId: customerUid,
        customerName: resolvedRecipientName,
        customerPhone: cleanPhone,
        deliveryAddress: formattedDeliveryAddress,
        deliveryCoordinates: gpsLocation?.consentGranted ? gpsLocation : undefined,
        storeId: 'errand-faqous-special',
        storeName: `خدمة هاتلي: ${storePlaceName}`,
        items: [
          {
            productId: 'custom-item-1',
            productName: `طلب خاص من (${storePlaceName})`,
            quantity: 1,
            unitPrice: budgetNum,
            totalPrice: budgetNum,
            customerNotes: itemsDescription,
          },
        ],
        subtotal: budgetNum,
        deliveryFee,
        discount: 0,
        total: estimatedTotal,
        paymentMethod,
        paymentStatus: 'unpaid',
        status: 'new',
        notes: `مكان الشراء: ${storePlaceAddress} | ملاحظات: ${specialNotes || 'لا توجد'}`,
        isCustomErrand: true,
        pickupAddressText: `${storePlaceName} (${storePlaceAddress})`,
      });

      if (newOrder) {
        onOrderSuccess(newOrder);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر إرسال الطلب، يرجى المحاولة ثانية';
      setErrorMessage(msg);
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="max-w-4xl mx-auto space-y-8 pb-32"
      style={keyboardHeight > 0 ? { paddingBottom: `${keyboardHeight + 120}px` } : undefined}
    >
      {/* Top Hero Banner */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-paper rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden ">
        <div className="absolute top-0 start-0 w-96 h-96 bg-warning-light rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
            <Zap className="w-3.5 h-3.5" />
            خدمة هاتلي ومرسول أوردرك في فاقوس
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white leading-tight">
            اطلب أي شيء من أي مكان في فاقوس 🛵
          </h1>
          <p className="text-xs sm:text-sm text-paper max-w-2xl leading-relaxed">
            هل تحتاج إلى دواء من صيدلية معينة، أو أوراق وطرد، أو مشتريات من متجر غير مدرج في التطبيق؟
            اكتب تفاصيل طلبك وسيقوم المندوب بشرائه وتوصيله إلى باب منزلك فوراً بأقل تكلفة توصيل.
          </p>
        </div>
      </div>

      {/* Popular Suggestions in Faqous */}
      <div className="space-y-3">
        <div className="text-xs font-bold text-ink-muted uppercase tracking-wider">
          أماكن ومتاجر يطلب منها أهل فاقوس باستمرار:
        </div>
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2.5">
          {FACOUS_POPULAR_PLACES.map((place, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setStorePlaceName(place.name);
                setStorePlaceAddress(`فاقوس - ${place.name}`);
              }}
              className="p-3 text-start rounded-[14px] bg-white border border-sand hover:border-brand hover:bg-brand-light transition-all  group"
            >
              <div className="text-xs font-bold text-ink group-hover:text-brand truncate">
                {place.name}
              </div>
              <div className="text-[13px] text-ink-muted mt-0.5 truncate">{place.category}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Order Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-[14px] p-4 sm:p-8 border border-sand  space-y-6">
        {errorMessage && (
          <div className="p-4 bg-hibiscus-light border border-hibiscus rounded-[14px] flex items-start gap-3 text-xs text-hibiscus">
            <AlertCircle className="w-5 h-5 text-hibiscus shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Step 1: Where to buy */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink border-b border-sand pb-2">
            <div className="w-6 h-6 rounded-lg bg-brand-light text-brand flex items-center justify-center text-xs shrink-0">
              1
            </div>
            <span>من أين تريد أن يشتري المندوب؟ (مكان الشراء في فاقوس)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                اسم المحل / الصيدلية / المكان *
              </label>
              <input
                type="text"
                required
                value={storePlaceName}
                onChange={(e) => setStorePlaceName(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: صيدلية الطرشوبي أو حلويات توينكي"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                عنوان المكان أو أقرب معلم في فاقوس
              </label>
              <input
                type="text"
                value={storePlaceAddress}
                onChange={(e) => setStorePlaceAddress(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: شارع الدروس أمام البنك الأهلي"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>
          </div>
        </div>

        {/* Step 2: What to buy */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink border-b border-sand pb-2">
            <div className="w-6 h-6 rounded-lg bg-brand-light text-brand flex items-center justify-center text-xs shrink-0">
              2
            </div>
            <span>تفاصيل المشتريات والميزانية التقريبية</span>
          </div>

          <div>
            <label className="text-xs font-bold text-ink block mb-1.5">
              قائمة الطلبات بالتفصيل *
            </label>
            <textarea
              required
              rows={4}
              value={itemsDescription}
              onChange={(e) => setItemsDescription(e.target.value)}
              onFocus={handleInputFocus}
              placeholder="اكتب كل الأصناف والكميات، مثال:&#10;1- علبة بنادول إكسترا من الصيدلية&#10;2- شريط بنادول أزرق&#10;3- كيلو موز تفاحي طازج&#10;4- خبز بلدي ساخن من الفرن"
              className="w-full p-4 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all leading-relaxed scroll-mb-32"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                الميزانية التقريبية للمشتريات (ج.م)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="10"
                  step="5"
                  value={estimatedBudget}
                  onChange={(e) => setEstimatedBudget(e.target.value)}
                  onFocus={handleInputFocus}
                  className="w-full ps-4 pe-12 py-3 bg-paper border border-sand rounded-[8px] text-[16px] font-bold focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
                />
                <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted">
                  ج.م
                </span>
              </div>
              <p className="text-[13px] text-ink-muted mt-1">
                سيشتري المندوب الطلب بالفاتورة الفعلية ويحاسبك عليها بدقة عند التسليم.
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                ملاحظات خاصة للمندوب (اختياري)
              </label>
              <input
                type="text"
                value={specialNotes}
                onChange={(e) => setSpecialNotes(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: يرجى إحضار فاتورة الصيدلية، أو الاتصال بي قبل الشراء"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>
          </div>
        </div>

        {/* Step 3: Where to deliver */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink border-b border-sand pb-2">
            <div className="w-6 h-6 rounded-lg bg-brand-light text-brand flex items-center justify-center text-xs shrink-0">
              3
            </div>
            <span>عنوان التوصيل في فاقوس وتكلفة التوصيل</span>
          </div>

          {/* City or Village selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDeliveryArea('city')}
              className={`p-4 rounded-[14px] border text-start transition-all ${
                deliveryArea === 'city'
                  ? 'border-brand bg-brand-light text-brand font-bold ring-2 ring-brand/20'
                  : 'border-sand bg-white hover:border-sand text-ink'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">داخل مدينة فاقوس</span>
                {isTenEgpPromoActive ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand">
                    <span className="line-through text-ink-muted font-normal">15 ج.م</span>
                    <span>{FAQOUS_DELIVERY_PROMO.feeEgp} ج.م (عرض اليوم)</span>
                  </span>
                ) : (
                  <span className="text-xs font-bold text-brand">15 ج.م</span>
                )}
              </div>
              <div className="text-[13px] text-ink-muted mt-1">
                شارع الدروس، الجمهورية، المحطة، كفر البلاسي، المنشية، الساحة
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDeliveryArea('village')}
              className={`p-4 rounded-[14px] border text-start transition-all ${
                deliveryArea === 'village'
                  ? 'border-brand bg-brand-light text-brand font-bold ring-2 ring-brand/20'
                  : 'border-sand bg-white hover:border-sand text-ink'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">القرى والمراكز المحيطة</span>
                <span className="text-xs font-bold text-brand">25 ج.م</span>
              </div>
              <div className="text-[13px] text-ink-muted mt-1">
                الديدامون، قنتير، الصالحية القديمة، السماعنة، الغزالي
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                الاسم الكامل *
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: أحمد محمد"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                رقم الموبايل للتواصل *
              </label>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                required
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="010XXXXXXXX"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] text-end font-mono focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink block mb-1.5">
                عنوان التوصيل بالتفصيل *
              </label>
              <input
                type="text"
                required
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="مثال: شارع الدروس، عمارة النور الدور الثالث شقة 5"
                className="w-full px-4 py-3 bg-paper border border-sand rounded-[8px] text-[16px] focus:outline-none focus:border-brand focus:bg-white transition-all scroll-mb-32"
              />
            </div>
          </div>

          <ConsentGeolocationCard
            gpsLocation={gpsLocation}
            onGpsLocationChange={setGpsLocation}
            onResolvedAddress={(readable) => {
              setDropoffAddress(readable);
            }}
          />
        </div>

        {/* Payment and Cost summary */}
        <div className="bg-paper rounded-[14px] p-5 border border-sand space-y-3">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>ميزانية المشتريات التقديرية:</span>
            <span className="font-bold text-ink">{parseFloat(estimatedBudget) || 0} ج.م</span>
          </div>
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>أجرة توصيل مندوب أوردرك في فاقوس:</span>
            <span className="font-bold text-brand">
              {deliveryFee} ج.م
              {isTenEgpPromoActive && deliveryArea === 'city' ? ' (عرض اليوم)' : ''}
            </span>
          </div>
          <div className="pt-2 border-t border-sand flex items-center justify-between text-sm font-bold text-ink">
            <span>الإجمالي التقريبي للدفع للمندوب:</span>
            <span className="text-base text-brand">{estimatedTotal} ج.م</span>
          </div>
          <div className="text-[13px] text-ink-muted">
            طريقة الدفع: <span className="font-bold">كاش عند استلام الطلب والفاتورة فقط</span>.
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-4 bg-brand hover:bg-brand active:scale-[0.99] text-white rounded-[14px] font-bold text-sm  shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
        >
          <Bike className="w-5 h-5" />
          <span>{submitting ? 'جارٍ إرسال طلبك لمندوبي فاقوس...' : `تأكيد طلب التوصيل الخاص (${estimatedTotal} ج.م)`}</span>
        </button>
      </form>
    </div>
  );
};
