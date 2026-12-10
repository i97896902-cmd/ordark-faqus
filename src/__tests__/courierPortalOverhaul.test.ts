import { describe, it, expect, beforeEach } from 'vitest';
import {
  addCourierByPhoneAndCode,
  assignCourierToOrder,
  clearAllCouriers,
  clearCourierPhoneSession,
  completeOrderByCourier,
  getSavedCourierPhoneSession,
  loginCourierWithPhoneAndCode,
  recordCourierCashSettlement,
  rejectOrderByCourier,
  unassignCourierFromOrder,
} from '../services/courierService';
import { createOrder, verifyOrderDeliveryPin } from '../services/orderService';
import {
  calculateDistanceMeters,
  computeCourierFinancials,
  evaluateCourierDeliveryGeofence,
} from '../utils/geofence';
import { FAQOUS_ZONES } from '../services/courierService';
import { Order } from '../types';

describe('Courier Portal Overhaul — Auth, Geofence, Earnings, Notifications & Admin Controls', () => {
  beforeEach(async () => {
    clearCourierPhoneSession();
    await clearAllCouriers();
  });

  it('1. registers a courier by phone + access code and logs in with Arabic or English numerals while rejecting wrong code', async () => {
    const courier = await addCourierByPhoneAndCode({
      name: 'أحمد سعيد',
      phone: '01012345678',
      accessCode: '4821',
      plateNumber: 'ش ر ق ١٢٣٤',
    });

    expect(courier.phone).toBe('01012345678');
    expect(courier.accessCodeHash).toBeTruthy();

    // Wrong code fails
    await expect(loginCourierWithPhoneAndCode('01012345678', '9999')).rejects.toThrow();

    // Unregistered phone fails
    await expect(loginCourierWithPhoneAndCode('01199998888', '4821')).rejects.toThrow();

    // Arabic numerals login succeeds and sets session
    const logged = await loginCourierWithPhoneAndCode('٠١٠١٢٣٤٥٦٧٨', '٤٨٢١');
    expect(logged.id).toBe(courier.id);
    expect(getSavedCourierPhoneSession()?.courierId).toBe(courier.id);
  });

  it('2. locks delivery button outside geofence (>250m) and unlocks it inside geofence (<=250m)', () => {
    const customerOrder: Pick<Order, 'deliveryAddress' | 'deliveryCoordinates'> = {
      deliveryAddress: 'شارع الدروس - فاقوس',
      deliveryCoordinates: {
        lat: 30.7328,
        lng: 31.7981,
        accuracyMeters: 10,
        capturedAt: '2026-12-08T10:00:00.000Z',
        consentGranted: true,
      },
    };

    // Courier ~1.1km away -> blocked
    const farCheck = evaluateCourierDeliveryGeofence(
      { latitude: 30.742, longitude: 31.805, isLiveGpsActive: true },
      customerOrder,
      FAQOUS_ZONES
    );
    expect(farCheck.withinRange).toBe(false);
    expect(farCheck.distanceMeters).toBeGreaterThan(250);

    // Courier ~60m away -> unlocked
    const nearCheck = evaluateCourierDeliveryGeofence(
      { latitude: 30.7332, longitude: 31.7984, isLiveGpsActive: true },
      customerOrder,
      FAQOUS_ZONES
    );
    expect(nearCheck.withinRange).toBe(true);
    expect(nearCheck.distanceMeters).toBeLessThanOrEqual(250);
    expect(calculateDistanceMeters(30.7328, 31.7981, 30.7332, 31.7984)).toBe(
      nearCheck.distanceMeters
    );
  });

  it('3. computes today/week earnings, cash in hand vs due to app, and zeros cash in hand on settlement', async () => {
    const courier = await addCourierByPhoneAndCode({
      name: 'مصطفى علي',
      phone: '01234567890',
      accessCode: '1122',
    });

    const nowIso = new Date().toISOString();
    const completedOrders: Order[] = [
      {
        id: 'ord-fin-1',
        orderNumber: 'ORDK-1001',
        customerId: 'guest-01000000001',
        customerName: 'عميل ١',
        customerPhone: '01000000001',
        deliveryAddress: 'فاقوس',
        storeId: 's1',
        storeName: 'مطعم ١',
        items: [],
        subtotal: 180,
        deliveryFee: 20,
        discount: 0,
        total: 200,
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'paid',
        status: 'delivered',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'ord-fin-2',
        orderNumber: 'ORDK-1002',
        customerId: 'guest-01000000002',
        customerName: 'عميل ٢',
        customerPhone: '01000000002',
        deliveryAddress: 'فاقوس',
        storeId: 's1',
        storeName: 'مطعم ١',
        items: [],
        subtotal: 100,
        deliveryFee: 25,
        discount: 0,
        total: 125,
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'paid',
        status: 'delivered',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    const summaryBefore = computeCourierFinancials(completedOrders, courier);
    // Delivery fees: 20 + 25 = 45; 20% commission = 4 + 5 = 9; net courier = 16 + 20 = 36
    // Cash collected: 200 + 125 = 325; due to app = 325 - 36 = 289
    expect(summaryBefore.todayCount).toBe(2);
    expect(summaryBefore.todayEarnings).toBe(36);
    expect(summaryBefore.weekEarnings).toBe(36);
    expect(summaryBefore.totalCashCollected).toBe(325);
    expect(summaryBefore.cashInHand).toBe(325);
    expect(summaryBefore.dueToApp).toBe(289);

    const settledCourier = await recordCourierCashSettlement(
      courier.id,
      325,
      'توريد كاش اختباري'
    );
    expect(settledCourier?.settledCashAmount).toBe(325);

    const summaryAfter = computeCourierFinancials(completedOrders, settledCourier);
    expect(summaryAfter.cashInHand).toBe(0);
    expect(summaryAfter.settledCashAmount).toBe(325);
  });

  it('4. logs acceptance, courier rejection with reason, and admin withdrawal in order.statusHistory', async () => {
    const courier = await addCourierByPhoneAndCode({
      name: 'خالد حسن',
      phone: '01122334455',
      accessCode: '3344',
    });

    const created = await createOrder({
      customerId: 'guest-01099887766',
      customerName: 'محمد كريم',
      customerPhone: '01099887766',
      deliveryAddress: 'شارع الدروس - فاقوس',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      items: [
        {
          productId: 'p1',
          productName: 'ساندوتش دونر',
          quantity: 1,
          unitPrice: 120,
          totalPrice: 120,
        },
      ],
      subtotal: 120,
      deliveryFee: 15,
      discount: 0,
      total: 135,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      status: 'new',
    });

    const assigned = await assignCourierToOrder(created, courier, true);
    expect(assigned?.courierId).toBe(courier.id);
    expect(assigned?.status).toBe('out_for_delivery');
    expect(
      assigned?.statusHistory?.some((h) => h.note?.includes('استلم المندوب'))
    ).toBe(true);

    const rejected = await rejectOrderByCourier(
      assigned!,
      courier,
      'بعيد عن موقعي الحالي'
    );
    expect(rejected.courierId).toBe('');
    expect(rejected.rejectedCourierIds).toContain(courier.id);
    expect(
      rejected.statusHistory?.some((h) => h.note?.includes('رفض المندوب'))
    ).toBe(true);

    const reassigned = await assignCourierToOrder(rejected, courier, true);
    const withdrawn = await unassignCourierFromOrder(
      reassigned!,
      'توجيه لمندوب أقرب'
    );
    expect(withdrawn.courierId).toBe('');
    expect(withdrawn.status).toBe('accepted');
    expect(
      withdrawn.statusHistory?.some((h) =>
        h.note?.includes('تم سحب الطلب من المندوب')
      )
    ).toBe(true);

    // Verify delivery PIN works via deliveryPinHash even without Firebase auth
    const pinOk = await verifyOrderDeliveryPin(
      created.id,
      created.deliveryPin!,
      created
    );
    expect(pinOk.valid).toBe(true);

    const pinBad = await verifyOrderDeliveryPin(created.id, '0000', created);
    if (created.deliveryPin !== '0000') {
      expect(pinBad.valid).toBe(false);
    }

    const reAssignedForDelivery = await assignCourierToOrder(withdrawn, courier, true);
    const delivered = await completeOrderByCourier(
      reAssignedForDelivery!,
      courier,
      created.deliveryPin!
    );
    expect(delivered?.status).toBe('delivered');
    expect(delivered?.paymentStatus).toBe('paid');
  });
});
