import { describe, it, expect } from 'vitest';
import { Order } from '../types';
import {
  mergeCustomerProfiles,
  normalizeCustomerPhone,
} from '../services/customerProfileService';
import {
  buildCustomersExcelCsv,
  CUSTOMER_EXPORT_HEADERS,
  escapeExcelCsvCell,
} from '../utils/excelExport';
import {
  captureExplicitConsentedLocation,
  resolveReadableAddressFromCoords,
} from '../utils/browserGeolocation';

function makeSampleOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: `ord-${Math.random().toString(36).slice(2, 8)}`,
    orderNumber: 'ORDK-2026-1001',
    customerId: 'guest-01012345678',
    customerName: 'كريم فتحي',
    customerPhone: '01012345678',
    deliveryAddress: 'حي الزهور - شارع ٩ عمارة ٤',
    storeId: 'store-doner-ali',
    storeName: 'دونر علي',
    items: [
      {
        productId: 'p1',
        productName: 'ساندوتش شاورما',
        quantity: 2,
        unitPrice: 90,
        totalPrice: 180,
      },
    ],
    subtotal: 180,
    deliveryFee: 15,
    discount: 0,
    total: 195,
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'unpaid',
    status: 'delivered',
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:30:00.000Z',
    ...overrides,
  };
}

describe('Customer Profile System (Primary Key, Geolocation, Export & Privacy)', () => {
  it('merges repeat orders with the same phone number (including Arabic numerals / +20) into a single profile', () => {
    const orders: Order[] = [
      makeSampleOrder({
        id: 'ord-1',
        orderNumber: 'ORDK-2026-1001',
        customerName: 'كريم فتحي',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس - شارع الدروس',
        total: 150,
        createdAt: '2026-12-01T10:00:00.000Z',
        deliveryCoordinates: {
          lat: 30.7328,
          lng: 31.7981,
          accuracyMeters: 18,
          capturedAt: '2026-12-01T10:00:00.000Z',
          consentGranted: true,
        },
      }),
      makeSampleOrder({
        id: 'ord-2',
        orderNumber: 'ORDK-2026-1002',
        customerName: 'كريم فتحي محمود',
        customerPhone: '+20 101 234 5678',
        deliveryAddress: 'فاقوس - حي المنشية الجديدة',
        total: 250,
        createdAt: '2026-12-05T18:30:00.000Z',
      }),
      makeSampleOrder({
        id: 'ord-3',
        orderNumber: 'ORDK-2026-1003',
        customerName: 'كريم فتحي',
        customerPhone: '٠١٠١٢٣٤٥٦٧٨',
        deliveryAddress: 'فاقوس - طلب ملغي',
        total: 500,
        status: 'cancelled',
        createdAt: '2026-12-06T09:00:00.000Z',
      }),
      makeSampleOrder({
        id: 'ord-4',
        orderNumber: 'ORDK-2026-1004',
        customerName: 'هدى مصطفى',
        customerPhone: '01122334455',
        deliveryAddress: 'فاقوس - شارع أحمد عرابي',
        total: 190,
        createdAt: '2026-12-07T14:00:00.000Z',
      }),
    ];

    const profiles = mergeCustomerProfiles([], orders);
    expect(profiles).toHaveLength(2);

    const kareem = profiles.find((p) => p.phone === '01012345678');
    expect(kareem).toBeDefined();
    expect(kareem!.ordersCount).toBe(2); // Cancelled order excluded from valid count & spend
    expect(kareem!.totalSpent).toBe(400);
    expect(kareem!.name).toBe('كريم فتحي محمود');
    expect(kareem!.address).toBe('فاقوس - حي المنشية الجديدة');
    expect(kareem!.lastOrderAt).toBe('2026-12-05T18:30:00.000Z');
    expect(kareem!.gpsLocation?.lat).toBe(30.7328);
    expect(kareem!.locationConsentGranted).toBe(true);
  });

  it('excludes erased customers up to their erasure timestamp while permitting fresh orders later', () => {
    const oldOrder = makeSampleOrder({
      id: 'ord-old',
      customerPhone: '01099887766',
      customerName: 'سارة علي',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    const newOrderAfterErase = makeSampleOrder({
      id: 'ord-new',
      customerPhone: '01099887766',
      customerName: 'سارة علي',
      total: 120,
      createdAt: '2026-12-08T12:00:00.000Z',
    });

    const erasedAt = '2026-12-07T12:00:00.000Z';
    const onlyOld = mergeCustomerProfiles([], [oldOrder], { '01099887766': erasedAt });
    expect(onlyOld).toHaveLength(0);

    const withNew = mergeCustomerProfiles([], [oldOrder, newOrderAfterErase], {
      '01099887766': erasedAt,
    });
    expect(withNew).toHaveLength(1);
    expect(withNew[0]!.ordersCount).toBe(1);
    expect(withNew[0]!.totalSpent).toBe(120);
  });

  it('requires explicit consent before invoking geolocation and falls back gracefully without blocking', async () => {
    const noConsent = await captureExplicitConsentedLocation(false);
    expect(noConsent.ok).toBe(false);
    expect(noConsent.errorCode).toBe('PERMISSION_DENIED');

    // Unsupported navigator in Node returns clean non-blocking message
    const unsupported = await captureExplicitConsentedLocation(true);
    expect(unsupported.ok).toBe(false);
    expect(unsupported.errorCode).toBe('UNSUPPORTED');
    expect(unsupported.errorMessage).toBeTruthy();

    // Reverse geocoding uses Nominatim response when available and Faqous zone fallback on failure
    const resolvedFromMock = await resolveReadableAddressFromCoords(30.7328, 31.7981, {
      fetchImpl: (async () =>
        ({
          ok: true,
          json: async () => ({
            address: {
              road: 'شارع الدروس',
              city: 'فاقوس',
              state: 'الشرقية',
            },
          }),
        }) as unknown as Response) as typeof fetch,
    });
    expect(resolvedFromMock).toContain('شارع الدروس');
    expect(resolvedFromMock).toContain('فاقوس');

    const offlineFallback = await resolveReadableAddressFromCoords(30.7328, 31.7981, {
      fetchImpl: (async () => {
        throw new Error('Network offline');
      }) as typeof fetch,
    });
    expect(offlineFallback).toContain('فاقوس');
  });

  it('exports Arabic-safe UTF-8 BOM CSV Excel sheets with all columns and neutralizes formula injection', () => {
    const csv = buildCustomersExcelCsv([
      {
        phone: normalizeCustomerPhone('01055443322'),
        name: '=CMD|calc!A0 محمود',
        address: 'حي المنشية، شارع الجمهورية',
        gpsLocation: {
          lat: 30.7362,
          lng: 31.8015,
          accuracyMeters: 14,
          capturedAt: '2026-12-08T10:00:00.000Z',
          consentGranted: true,
        },
        locationConsentGranted: true,
        ordersCount: 4,
        totalSpent: 780,
        lastOrderAt: '2026-12-08T10:00:00.000Z',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-08T10:00:00.000Z',
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    for (const header of CUSTOMER_EXPORT_HEADERS) {
      expect(csv).toContain(header);
    }
    expect(csv).toContain('01055443322');
    expect(csv).toContain("'=CMD|calc!A0 محمود");
    expect(csv).toContain('حي المنشية، شارع الجمهورية');
    expect(csv).toContain('30.736200');
    expect(csv).toContain('31.801500');
    expect(escapeExcelCsvCell('+1234')).toBe('"\'+1234"');
  });
});
