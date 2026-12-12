import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createOrder,
  normalizeEgyptianPhone,
} from '../services/orderService';
import { CustomerGpsLocation, Order, PaymentMethod } from '../types';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';
import { useInputFocusScroll, useVisualViewport } from '../hooks/useVisualViewport';
import { ConsentGeolocationCard } from '../components/ConsentGeolocationCard';

interface CustomOrderPageProps {
  onBackToHome: () => void;
  onOrderSuccess: (order: Order) => void;
  onOpenAuth: () => void;
}

const PURCHASE_CATEGORIES = [
  'صيدلية',
  'مطعم',
  'سوبر ماركت',
  'حلويات',
  'خضار وفاكهة',
];

export const CustomOrderPage: React.FC<CustomOrderPageProps> = ({
  onBackToHome,
  onOrderSuccess,
  onOpenAuth: _onOpenAuth,
}) => {
  const { userProfile, currentUser } = useAuth();
  const { keyboardHeight } = useVisualViewport();
  const handleInputFocus = useInputFocusScroll();
  const savedGuest = React.useMemo(() => getSavedGuestContact(), []);

  const [storePlaceName, setStorePlaceName] = useState('');
  const [storePlaceAddress, setStorePlaceAddress] = useState('فاقوس - ');
  const [selectedPurchaseCategory, setSelectedPurchaseCategory] = useState('');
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
  const [specialNotes, setSpecialNotes] = useState('');
  const [gpsLocation, setGpsLocation] = useState<CustomerGpsLocation | null>(null);
  const paymentMethod: PaymentMethod = 'cash_on_delivery';
  const [submitting, setSubmitting] = useState(false);
  const isSubmittingRef = React.useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const parsedBudget = Math.max(0, parseFloat(estimatedBudget) || 0);
  const estimatedTotal = parsedBudget;

  React.useEffect(() => {
    if (userProfile) {
      if (!recipientName && userProfile.displayName) setRecipientName(userProfile.displayName);
      if (!recipientPhone && userProfile.phoneNumber) setRecipientPhone(userProfile.phoneNumber);
      if (!dropoffAddress && userProfile.addresses?.[0]?.street) {
        setDropoffAddress(`${userProfile.addresses[0].district} - ${userProfile.addresses[0].street}`);
      }
    }
  }, [userProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || submitting) return;
    setErrorMessage(null);

    if (!itemsDescription.trim()) {
      setErrorMessage('من فضلك اكتب تفاصيل الأشياء أو المشتريات المطلوبة.');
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
        deliveryFee: 0,
        deliveryFeeSetByAdmin: false,
        discount: 0,
        total: budgetNum,
        paymentMethod,
        paymentStatus: 'unpaid',
        status: 'new',
        notes: `مكان الشراء: ${storePlaceAddress} | ملاحظات: ${specialNotes || 'لا توجد'}`,
        isCustomErrand: true,
        pickupAddressText: `${storePlaceName} (${storePlaceAddress})`,
      });

      if (newOrder) onOrderSuccess(newOrder);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر إرسال الطلب، يرجى المحاولة ثانية'
      );
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mx-auto max-w-[720px] pb-28 md:pb-8"
      style={keyboardHeight > 0 ? { paddingBottom: `${keyboardHeight + 120}px` } : undefined}
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Bike className="h-5 w-5 text-brand" />
            <h1 className="text-[18px] font-extrabold text-ink">طلب خاص</h1>
          </div>
          <p className="mt-1 text-[12px] leading-5 text-ink-muted">
            خلينا نعرف ايه عايز توصلّه
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-sand bg-white px-3 text-[12px] font-bold text-ink hover:bg-tile"
        >
          <ArrowRight className="h-4 w-4" />
          <span>رجوع</span>
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[18px] border border-sand bg-white p-4 shadow-[0_4px_18px_rgba(20,45,35,0.04)] sm:p-6"
      >
        {errorMessage && (
          <div className="flex items-start gap-3 rounded-[12px] border border-hibiscus bg-hibiscus-light p-3 text-[13px] text-hibiscus">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <section className="space-y-3">
          <h2 className="text-[16px] font-extrabold text-ink">من فين؟</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {PURCHASE_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSelectedPurchaseCategory(category);
                  setStorePlaceName(category);
                }}
                className={`shrink-0 rounded-full px-3.5 py-2 text-[12px] font-bold transition-colors ${
                  selectedPurchaseCategory === category
                    ? 'border border-brand bg-mint-soft text-brand'
                    : 'border border-sand bg-white text-ink-muted hover:bg-tile'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-ink-muted">
              محل أو مكان الشراء
            </label>
            <input
              type="text"
              required
              value={storePlaceName}
              onChange={(e) => {
                setStorePlaceName(e.target.value);
                setSelectedPurchaseCategory('');
              }}
              onFocus={handleInputFocus}
              placeholder="مثال: صيدلية الطرشوبي"
              className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
            />
          </div>

          <button
            type="button"
            onClick={() => document.getElementById('pickup-address')?.focus()}
            className="flex min-h-[44px] items-center gap-1.5 text-[12px] font-bold text-brand"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة عنوان لمكان الشراء</span>
          </button>
          <input
            id="pickup-address"
            type="text"
            value={storePlaceAddress}
            onChange={(e) => setStorePlaceAddress(e.target.value)}
            onFocus={handleInputFocus}
            placeholder="عنوان المكان أو أقرب علامة (اختياري)"
            className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
          />
        </section>

        <section className="space-y-3 border-t border-sand pt-5">
          <h2 className="text-[16px] font-extrabold text-ink">عايز ايه؟</h2>
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-ink-muted">
              تفاصيل الطلب
            </label>
            <textarea
              required
              rows={4}
              value={itemsDescription}
              onChange={(e) => setItemsDescription(e.target.value)}
              onFocus={handleInputFocus}
              placeholder={"اكتب عايز ايه بالظبط، مثالك: علبة بنادول زرقاء من الصيدلية\nأو اتنين حليب ولازم فاتورة"}
              className="w-full resize-none rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] leading-6 placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[12px] font-bold text-ink-muted">
              الميزانية التقريبية
            </label>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[100, 200, 300, 500].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setEstimatedBudget(String(amount))}
                  className={`h-11 min-w-[58px] rounded-[10px] border px-3 text-[12px] font-bold transition-colors ${
                    parsedBudget === amount
                      ? 'border-brand bg-mint-soft text-brand'
                      : 'border-sand bg-white text-ink hover:border-brand'
                  }`}
                >
                  {amount}
                </button>
              ))}
              <div className="relative min-w-[84px]">
                <input
                  type="number"
                  min="10"
                  step="5"
                  value={estimatedBudget}
                  onChange={(e) => setEstimatedBudget(e.target.value)}
                  onFocus={handleInputFocus}
                  aria-label="ميزانية الطلب بالجنيه"
                  className="h-11 w-full rounded-[10px] border border-sand bg-white px-3 pe-10 text-[14px] font-bold text-ink focus:border-brand focus:outline-none"
                />
                <span className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-ink-muted">
                  ج.م
                </span>
              </div>
            </div>
            <p className="text-[11px] leading-5 text-ink-muted">
              فاتورة الطلب الفعلية هتدفعها حسب الأصناف المتاحة.
            </p>
          </div>

          <button
            type="button"
            onClick={() => document.getElementById('special-notes')?.focus()}
            className="flex min-h-[44px] items-center gap-1.5 text-[12px] font-bold text-brand"
          >
            <Plus className="h-4 w-4" />
            <span>ملاحظات إضافية</span>
          </button>
          <input
            id="special-notes"
            type="text"
            value={specialNotes}
            onChange={(e) => setSpecialNotes(e.target.value)}
            onFocus={handleInputFocus}
            placeholder="مثال: اتصل بي قبل الشراء"
            className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
          />
        </section>

        <section className="space-y-3 border-t border-sand pt-5">
          <h2 className="text-[16px] font-extrabold text-ink">يوصل لحد فين؟</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeliveryArea('city')}
              className={`min-h-[44px] flex-1 rounded-[10px] border px-3 text-[12px] font-bold ${
                deliveryArea === 'city'
                  ? 'border-brand bg-mint-soft text-brand'
                  : 'border-sand bg-white text-ink'
              }`}
            >
              داخل فاقوس
            </button>
            <button
              type="button"
              onClick={() => setDeliveryArea('village')}
              className={`min-h-[44px] flex-1 rounded-[10px] border px-3 text-[12px] font-bold ${
                deliveryArea === 'village'
                  ? 'border-brand bg-mint-soft text-brand'
                  : 'border-sand bg-white text-ink'
              }`}
            >
              قرى ومراكز
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-ink-muted">
              الاسم الكامل
            </label>
            <input
              type="text"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              onFocus={handleInputFocus}
              placeholder="الاسم"
              className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-ink-muted">
              رقم الموبايل للتواصل
            </label>
            <input
              type="tel"
              inputMode="tel"
              dir="ltr"
              required
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              onFocus={handleInputFocus}
              placeholder="01012345678"
              className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-end text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-ink-muted">
              عنوان التوصيل بالتفصيل
            </label>
            <input
              type="text"
              required
              value={dropoffAddress}
              onChange={(e) => setDropoffAddress(e.target.value)}
              onFocus={handleInputFocus}
              placeholder="العنوان"
              className="w-full rounded-[12px] border border-sand bg-white px-3.5 py-3 text-[15px] placeholder:text-slate-400 focus:border-brand focus:outline-none scroll-mb-32"
            />
          </div>

          <ConsentGeolocationCard
            gpsLocation={gpsLocation}
            onGpsLocationChange={setGpsLocation}
            onResolvedAddress={(readable) => setDropoffAddress(readable)}
          />
        </section>

        <div className="hidden rounded-[12px] border border-sand bg-paper p-4 md:block">
          <div className="flex items-center justify-between text-[12px] text-ink-muted">
            <span>ميزانية المشتريات</span>
            <span className="font-extrabold text-ink">{estimatedTotal} ج.م</span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-sand pt-3 text-[13px] font-bold">
            <span>رسوم التوصيل</span>
            <span className="text-brand">تحدد بعد التأكيد</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="fixed inset-x-0 bottom-16 z-30 flex min-h-[64px] items-center justify-between bg-white px-4 py-2 shadow-[0_-4px_18px_rgba(20,45,35,0.08)] disabled:opacity-70 md:static md:min-h-[54px] md:rounded-[12px] md:px-5"
        >
          <span className="min-w-[120px] rounded-[10px] bg-brand px-4 py-3 text-center text-[14px] font-extrabold text-white">
            {submitting ? 'جارٍ الإرسال...' : 'أكّد الطلب'}
          </span>
          <span className="text-start">
            <span className="block text-[10px] font-bold text-ink-muted">الإجمالي التقريبي</span>
            <span className="block text-[16px] font-extrabold text-ink">{estimatedTotal} ج.م</span>
          </span>
        </button>
      </form>
    </div>
  );
};
