import { CustomerProfileRecord } from '../types';

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and properly quotes CSV cells.
 */
export function escapeExcelCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const cleaned = str.replace(/\r?\n/g, ' ').trim();
  const safe = CSV_FORMULA_PREFIX.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatArabicOrderDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export const CUSTOMER_EXPORT_HEADERS = [
  'الاسم',
  'الموبايل',
  'العنوان',
  'خط العرض (Lat)',
  'خط الطول (Lng)',
  'دقة GPS (متر)',
  'حالة إذن الموقع',
  'عدد الطلبات',
  'إجمالي المدفوع (ج.م)',
  'آخر طلب',
] as const;

/**
 * Builds an Excel-compatible UTF-8 with BOM CSV string so Arabic text opens cleanly
 * in Microsoft Excel on Windows/macOS and Google Sheets without mojibake.
 */
export function buildCustomersExcelCsv(customers: CustomerProfileRecord[]): string {
  const headerLine = CUSTOMER_EXPORT_HEADERS.map(escapeExcelCsvCell).join(',');
  const rows = customers.map((customer) => {
    const hasGps = Boolean(
      customer.gpsLocation &&
        Number.isFinite(customer.gpsLocation.lat) &&
        Number.isFinite(customer.gpsLocation.lng)
    );
    const consentLabel = customer.locationConsentGranted
      ? 'موافق على تخزين GPS'
      : 'عنوان يدوي بدون GPS';

    const cells: unknown[] = [
      customer.name || 'عميل أوردرك',
      customer.phone,
      customer.address || 'غير محدد',
      hasGps ? customer.gpsLocation!.lat.toFixed(6) : '',
      hasGps ? customer.gpsLocation!.lng.toFixed(6) : '',
      hasGps ? Math.round(customer.gpsLocation!.accuracyMeters || 0) : '',
      consentLabel,
      customer.ordersCount,
      Math.round(Number(customer.totalSpent || 0) * 100) / 100,
      formatArabicOrderDate(customer.lastOrderAt),
    ];
    return cells.map(escapeExcelCsvCell).join(',');
  });

  // Prepend UTF-8 BOM (\uFEFF) so Excel detects UTF-8 Arabic encoding automatically
  return `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
}

export function exportCustomersToExcelCsv(
  customers: CustomerProfileRecord[],
  filenamePrefix = 'orderak-customers'
): void {
  const csvContent = buildCustomersExcelCsv(customers);
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${filenamePrefix}-${dateStamp}.csv`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
