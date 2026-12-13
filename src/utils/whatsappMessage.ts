import { Order } from '../types';
import { convertArabicAndPersianDigits } from '../../shared';

export const DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE = `مرحباً {customer_name} ❤️

شكراً لطلبك من Orderak!

تم استلام طلبك بنجاح، ودي تفاصيل طلبك:

رقم الطلب: #{order_id}
المنتجات: {products}
إجمالي الطلب: {total_price}
عنوان التوصيل: {address}

هنبدأ في تجهيز طلبك وهنكون معاك في كل خطوة.

شكراً لثقتك في Orderak ❤️`;

export const WHATSAPP_TEMPLATE_VARIABLES = [
  { key: '{customer_name}', label: 'اسم العميل' },
  { key: '{order_id}', label: 'رقم الطلب' },
  { key: '{products}', label: 'المنتجات' },
  { key: '{total_price}', label: 'إجمالي الطلب' },
  { key: '{address}', label: 'عنوان التوصيل' },
] as const;

export function formatEgyptWhatsAppPhone(phone: string | undefined | null): string {
  const normalized = convertArabicAndPersianDigits(phone || '');
  const digits = normalized.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0020')) return digits.slice(2);
  if (digits.startsWith('20') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `2${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `20${digits}`;
  if (digits.startsWith('0')) return `2${digits}`;
  return digits.startsWith('20') ? digits : `20${digits}`;
}

export function buildOrderProductsSummary(order: Pick<Order, 'items'>): string {
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) return 'طلب من اوردارك';
  return items
    .map((it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const name = (it.productName || it.product?.name || 'صنف').trim();
      const opts = it.selectedOptionsSummary ? ` (${it.selectedOptionsSummary})` : '';
      return `${qty}× ${name}${opts}`;
    })
    .join('، ');
}

export function buildOrderAddressText(order: Pick<Order, 'deliveryAddress'>): string {
  const addr = order.deliveryAddress;
  if (!addr) return 'فاقوس';
  if (typeof addr === 'string') return addr.trim() || 'فاقوس';
  return (
    [addr.city, addr.district, addr.street, addr.building, addr.details]
      .filter(Boolean)
      .join(' - ') || 'فاقوس'
  );
}

export function renderWhatsAppConfirmationMessage(
  order: Order,
  customTemplate?: string | null
): string {
  const template =
    customTemplate && customTemplate.trim().length > 0
      ? customTemplate
      : DEFAULT_WHATSAPP_CONFIRMATION_TEMPLATE;

  const totalText = `${Number(order.total || 0).toLocaleString('en-US')} ج.م${
    order.deliveryFeeSetByAdmin ? '' : ' (قبل تحديد التوصيل)'
  }`;

  const replacements: Record<string, string> = {
    '{customer_name}': (order.customerName || 'عميلنا العزيز').trim(),
    '{order_id}': (order.orderNumber || order.id || '').trim(),
    '{products}': buildOrderProductsSummary(order),
    '{total_price}': totalText,
    '{address}': buildOrderAddressText(order),
  };

  let output = template;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output;
}

export function buildWhatsAppOrderConfirmationUrl(
  order: Order,
  customTemplate?: string | null
): string | null {
  const waPhone = formatEgyptWhatsAppPhone(order.customerPhone);
  if (!waPhone || waPhone.length < 11) return null;
  const message = renderWhatsAppConfirmationMessage(order, customTemplate);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}
