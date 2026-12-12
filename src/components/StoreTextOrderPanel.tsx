import React, { useMemo, useState } from 'react';
import { AlertCircle, NotebookPen, ShoppingBasket } from 'lucide-react';
import { Order, Store } from '../types';
import { useAuth } from '../context/AuthContext';
import { createOrder } from '../services/orderService';
import { getSavedGuestContact, saveGuestContact } from '../utils/guestContact';
import {
  buildTextOrderInput,
  validateTextOrderDraft,
  TEXT_ORDER_MAX_ITEMS_LENGTH,
  TEXT_ORDER_MAX_BUDGET,
  TEXT_ORDER_MIN_BUDGET,
} from '../utils/textOrder';

interface StoreTextOrderPanelProps {
  store: Store;
  onOrderSuccess: (order: Order) => void;
}

const BUDGET_PRESETS = [100, 200, 300, 500];

/**
 * Shown instead of a product grid for any store that has no product list yet:
 * the customer writes the list in their own words, picks an approximate budget and sends.
 */
export const StoreTextOrderPanel: React.FC<StoreTextOrderPanelProps> = ({
  store,
  onOrderSuccess,
}) => {
  const { userProfile, currentUser } = useAuth();
  const savedGuest = useMemo(() => getSavedGuestContact(), []);

  const [itemsText, setItemsText] = useState('');
  const [budget, setBudget] = useState('100');
  const [customerName, setCustomerName] = useState(
    userProfile?.displayName || savedGuest.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    userProfile?.phoneNumber || savedGuest.phone || ''
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    (userProfile?.addresses?.[0]?.street
      ? `${userProfile.addresses[0].district} - ${userProfile.addresses[0].street}`
      : '') || savedGuest.detailedAddress || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSubmittingRef = React.useRef(false);

  const parsedBudget = Number(budget) || 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmittingRef.current || submitting) return;
    setErrorMessage(null);

    const draft = {
      store,
      itemsText,
      budget: parsedBudget,
      customerName,
      customerPhone,
      deliveryAddress,
    };

    const validationError = validateTextOrderDraft(draft);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      const cleanPhone = customerPhone.replace(/\D/g, '');
      const customerUid = currentUser?.uid || `guest-${cleanPhone}`;

      saveGuestContact({
        name: customerName.trim(),
        phone: cleanPhone,
        detailedAddress: deliveryAddress.trim(),
      });

      const newOrder = await createOrder(buildTextOrderInput(draft, customerUid));
      if (newOrder) onOrderSuccess(newOrder);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر إرسال الطلب، جرب تاني بعد شوية.'
      );
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[14px] border border-sand bg-surface p-4 sm:p-6 space-y-5"
    >
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
          <NotebookPen className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold text-ink">اكتب طلبك بكلامك</h2>
          <p className="mt-1 text-[15px] leading-7 text-ink-muted">
            {store.name} مش فيه قائمة أصناف جاهزة. اكتب اللي عايزه بالتفصيل وحدد ميزانية
            تقريبية، وإحنا نجيب الطلب ونوصله لك.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-start gap-3 rounded-[8px] border border-hibiscus bg-hibiscus-light p-3 text-[13px] leading-6 text-hibiscus">
          <AlertCircle className="mt-0.5 w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="text-order-items"
          className="mb-1.5 block text-[13px] font-bold text-ink-muted"
        >
          عايز ايه بالتفصيل؟
        </label>
        <textarea
          id="text-order-items"
          required
          rows={5}
          maxLength={TEXT_ORDER_MAX_ITEMS_LENGTH}
          value={itemsText}
          onChange={(event) => setItemsText(event.target.value)}
          placeholder={'مثال: ٢ كيلو أرز، علبة زيت ١ لتر، ٦ بيضات، ومسحوق غسيل ٣ كيلو'}
          className="w-full resize-none rounded-[8px] border border-sand bg-paper px-3.5 py-3 text-[15px] leading-7 text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <span className="block text-[13px] font-bold text-ink-muted">
          الميزانية التقريبية
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {BUDGET_PRESETS.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setBudget(String(amount))}
              aria-pressed={parsedBudget === amount}
              className={`min-h-11 min-w-[64px] rounded-[8px] border px-3 text-[13px] font-bold transition-colors cursor-pointer tabular-nums ${
                parsedBudget === amount
                  ? 'border-brand bg-brand-light text-brand'
                  : 'border-sand bg-surface text-ink hover:border-brand'
              }`}
            >
              {amount}
            </button>
          ))}
          <div className="relative min-w-[110px]">
            <input
              type="number"
              min={TEXT_ORDER_MIN_BUDGET}
              max={TEXT_ORDER_MAX_BUDGET}
              step={5}
              inputMode="numeric"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              aria-label="الميزانية التقريبية بالجنيه"
              className="min-h-11 w-full rounded-[8px] border border-sand bg-surface px-3 pe-12 text-[15px] font-bold text-ink tabular-nums focus:border-brand focus:outline-none"
            />
            <span className="absolute end-3 top-1/2 -translate-y-1/2 text-[13px] font-bold text-ink-muted">
              ج.م
            </span>
          </div>
        </div>
        <p className="text-[13px] leading-6 text-ink-muted">
          الفاتورة الفعلية بتتحسب على الأسعار الحقيقية يوم التوصيل، ورسوم التوصيل بتحددها
          الإدارة بعد تأكيد الطلب.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="text-order-name"
            className="mb-1.5 block text-[13px] font-bold text-ink-muted"
          >
            الاسم الكامل
          </label>
          <input
            id="text-order-name"
            type="text"
            required
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
            placeholder="الاسم"
            className="min-h-11 w-full rounded-[8px] border border-sand bg-surface px-3.5 text-[15px] text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="text-order-phone"
            className="mb-1.5 block text-[13px] font-bold text-ink-muted"
          >
            رقم الموبايل للتواصل
          </label>
          <input
            id="text-order-phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            required
            value={customerPhone}
            onChange={(event) => setCustomerPhone(event.target.value)}
            placeholder="01012345678"
            className="min-h-11 w-full rounded-[8px] border border-sand bg-surface px-3.5 text-[15px] text-ink text-end placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="text-order-address"
          className="mb-1.5 block text-[13px] font-bold text-ink-muted"
        >
          عنوان التوصيل بالتفصيل
        </label>
        <input
          id="text-order-address"
          type="text"
          required
          value={deliveryAddress}
          onChange={(event) => setDeliveryAddress(event.target.value)}
          placeholder="مثال: شارع الجمهورية - عمارة ٤ - الدور التاني"
          className="min-h-11 w-full rounded-[8px] border border-sand bg-surface px-3.5 text-[15px] text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[52px] w-full rounded-[8px] bg-brand px-4 text-[17px] font-bold text-white transition-colors hover:bg-brand-deep disabled:opacity-70 cursor-pointer"
      >
        {submitting ? 'جارٍ الإرسال...' : 'أرسل الطلب'}
      </button>

      <div className="flex items-center gap-2 text-[13px] leading-6 text-ink-muted">
        <ShoppingBasket className="w-4 h-4 shrink-0 text-brand" />
        <span>الطلب يوصل للإدارة زي أي طلب خاص، ونتواصل معاك لتأكيد الأصناف والفاتورة.</span>
      </div>
    </form>
  );
};
