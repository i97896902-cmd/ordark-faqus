import { Store } from '../types';
import { createOrder, normalizeEgyptianPhone } from '../services/orderService';

/**
 * Free-text ordering for stores that carry no product list.
 *
 * The customer writes the list in their own words plus an approximate budget, and the
 * order goes through the same custom-errand path as the «طلب خاص» page so it lands in
 * the admin exactly like any other errand order.
 */

export const TEXT_ORDER_MIN_BUDGET = 10;
export const TEXT_ORDER_MAX_BUDGET = 4950;
export const TEXT_ORDER_MAX_ITEMS_LENGTH = 600;

export type TextOrderInput = Parameters<typeof createOrder>[0];

export interface TextOrderDraft {
  store: Store;
  itemsText: string;
  budget: number;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
}

export function validateTextOrderDraft(draft: TextOrderDraft): string | null {
  if (draft.itemsText.trim().length < 3) {
    return 'اكتب تفاصيل طلبك بكلامك الأول (٣ أحرف على الأقل).';
  }

  const budget = Number(draft.budget);
  if (
    !Number.isFinite(budget) ||
    budget < TEXT_ORDER_MIN_BUDGET ||
    budget > TEXT_ORDER_MAX_BUDGET
  ) {
    return `الميزانية التقريبية لازم تكون بين ${TEXT_ORDER_MIN_BUDGET} و ${TEXT_ORDER_MAX_BUDGET} ج.م.`;
  }

  if (draft.customerName.trim().length < 2) {
    return 'اكتب اسم المستلم.';
  }

  const cleanPhone = normalizeEgyptianPhone(draft.customerPhone);
  if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
    return 'رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.';
  }

  if (draft.deliveryAddress.trim().length < 5) {
    return 'اكتب عنوان التوصيل بالتفصيل (٥ أحرف على الأقل).';
  }

  return null;
}

export function buildTextOrderInput(
  draft: TextOrderDraft,
  customerId: string
): TextOrderInput {
  const budget = Math.max(0, Number(draft.budget) || 0);
  const itemsText = draft.itemsText.trim().slice(0, TEXT_ORDER_MAX_ITEMS_LENGTH);
  const cleanPhone = normalizeEgyptianPhone(draft.customerPhone);
  const storeName = draft.store.name;

  return {
    customerId,
    customerName: draft.customerName.trim(),
    customerPhone: cleanPhone,
    deliveryAddress: `فاقوس - داخل مدينة فاقوس - ${draft.deliveryAddress.trim()}`,
    storeId: draft.store.id,
    storeName,
    items: [
      {
        productId: `custom-item-${draft.store.id}`,
        productName: `طلب بكلام العميل من ${storeName}`,
        quantity: 1,
        unitPrice: budget,
        totalPrice: budget,
        customerNotes: itemsText,
      },
    ],
    subtotal: budget,
    deliveryFee: 0,
    deliveryFeeSetByAdmin: false,
    discount: 0,
    total: budget,
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'unpaid',
    status: 'new',
    notes: `طلب بكلام العميل من ${storeName}: ${itemsText}`,
    isCustomErrand: true,
    pickupAddressText: storeName,
  };
}
