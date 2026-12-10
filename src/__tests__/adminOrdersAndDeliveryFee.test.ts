import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Order } from '../types';
import {
  buildOrdersExcelCsv,
  ORDER_EXPORT_HEADERS,
} from '../utils/excelExport';
import {
  clearMemoryOrdersForTests,
  createOrder,
  deleteOrderById,
  deleteOrdersBulk,
  deleteOrderWithPassword,
  deleteOrdersBulkWithPassword,
  mergeWithFallbackOrders,
  saveMemoryFallbackOrder,
  verifyOrderDeletionPassword,
} from '../services/orderService';
import { confirmOrderAndSetDeliveryFee } from '../services/adminService';
import { computeTodayAdminStats } from '../pages/admin/hooks/useAdminOrders';

vi.mock('../firebase/config', () => ({
  auth: { currentUser: null },
  db: {},
  analytics: null,
  isCurrentUserAdmin: vi.fn(async () => true),
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>(
    'firebase/firestore'
  );
  return {
    ...actual,
    doc: vi.fn((_db, col, id) => ({ path: `${col}/${id}`, id })),
    getDoc: vi.fn(async () => ({ exists: () => false })),
    setDoc: vi.fn(async () => undefined),
    deleteDoc: vi.fn(async () => undefined),
    collection: vi.fn(),
    getDocs: vi.fn(async () => ({ docs: [], empty: true, size: 0, forEach: () => {} })),
    query: vi.fn(),
    where: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    onSnapshot: vi.fn(() => () => {}),
    increment: vi.fn((n) => n),
  };
});

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: `ord-${Math.random().toString(36).slice(2, 8)}`,
    orderNumber: 'ORDK-2026-2001',
    customerId: 'guest-01012345678',
    customerName: 'أحمد حسن',
    customerPhone: '01012345678',
    deliveryAddress: 'فاقوس - شارع الدروس',
    storeId: 'store-doner-ali',
    storeName: 'دونر علي',
    items: [
      {
        productId: 'p1',
        productName: 'وجبة شاورما',
        quantity: 2,
        unitPrice: 100,
        totalPrice: 200,
      },
    ],
    subtotal: 200,
    deliveryFee: 0,
    deliveryFeeSetByAdmin: false,
    discount: 0,
    total: 200,
    paymentMethod: 'cash_on_delivery',
    paymentStatus: 'unpaid',
    status: 'new',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('Admin Orders Export, Delete & Deferred Delivery Fee Flow', () => {
  beforeEach(() => {
    clearMemoryOrdersForTests();
  });

  it('builds Arabic UTF-8 BOM Excel CSV for admin orders with formula injection sanitization and unset/set delivery fee', () => {
    const orders: Order[] = [
      makeOrder({
        id: 'ord-csv-1',
        orderNumber: 'ORDK-2026-3001',
        customerName: '=HYPERLINK("http://evil") سامي',
        deliveryFee: 0,
        deliveryFeeSetByAdmin: false,
        subtotal: 200,
        total: 200,
      }),
      makeOrder({
        id: 'ord-csv-2',
        orderNumber: 'ORDK-2026-3002',
        customerName: 'منى عادل',
        deliveryFee: 20,
        deliveryFeeSetByAdmin: true,
        subtotal: 150,
        total: 170,
        status: 'accepted',
      }),
    ];

    const csv = buildOrdersExcelCsv(orders);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    for (const h of ORDER_EXPORT_HEADERS) {
      expect(csv).toContain(h);
    }
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('لم يُحدد بعد');
    expect(csv).toContain('ORDK-2026-3002');
    expect(csv).toContain('مقبول');
  });

  it('creates new orders with deliveryFee = 0 and deliveryFeeSetByAdmin = false', async () => {
    const created = await createOrder({
      customerId: 'guest-01022334455',
      customerName: 'كريم محمود',
      customerPhone: '01022334455',
      deliveryAddress: 'فاقوس - المنشية الجديدة',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      items: [
        {
          productId: 'p1',
          productName: 'فتة شاورما',
          quantity: 1,
          unitPrice: 180,
          totalPrice: 180,
        },
      ],
      subtotal: 180,
      deliveryFee: 25, // Must be ignored when not set by admin
      discount: 10,
      total: 195,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'unpaid',
      status: 'new',
    });

    expect(created.deliveryFee).toBe(0);
    expect(created.deliveryFeeSetByAdmin).toBe(false);
    expect(created.total).toBe(170); // 180 - 10 without deliveryFee
  });

  it('allows admin to confirm order and set deliveryFee, recalculating total and persisting deliveryFeeSetByAdmin = true', async () => {
    const base = makeOrder({
      id: 'ord-fee-1',
      subtotal: 250,
      discount: 20,
      deliveryFee: 0,
      deliveryFeeSetByAdmin: false,
      total: 230,
      status: 'new',
    });
    saveMemoryFallbackOrder(base);

    const updated = await confirmOrderAndSetDeliveryFee('ord-fee-1', 25, {
      notes: 'توصيل لحي المنشية',
      fallbackBaseOrder: base,
    });

    expect(updated).not.toBeNull();
    expect(updated!.deliveryFee).toBe(25);
    expect(updated!.deliveryFeeSetByAdmin).toBe(true);
    expect(updated!.total).toBe(255); // 250 + 25 - 20
    expect(updated!.status).toBe('accepted');
    expect(updated!.statusNotes).toBe('توصيل لحي المنشية');
  });

  it('deletes single and bulk orders and blocks deleted IDs from returning via fallback merges', async () => {
    const o1 = makeOrder({ id: 'ord-del-1', orderNumber: 'ORDK-1' });
    const o2 = makeOrder({ id: 'ord-del-2', orderNumber: 'ORDK-2' });
    const o3 = makeOrder({ id: 'ord-keep-3', orderNumber: 'ORDK-3' });

    saveMemoryFallbackOrder(o1);
    saveMemoryFallbackOrder(o2);
    saveMemoryFallbackOrder(o3);

    await deleteOrderById('ord-del-1');
    let merged = mergeWithFallbackOrders([o1, o2, o3]);
    expect(merged.map((o) => o.id)).toEqual(['ord-del-2', 'ord-keep-3']);

    // Even attempting to re-save o1 into fallback cache is ignored because it was deleted
    saveMemoryFallbackOrder(o1);
    merged = mergeWithFallbackOrders([]);
    expect(merged.some((o) => o.id === 'ord-del-1')).toBe(false);

    const deletedCount = await deleteOrdersBulk(['ord-del-2', 'ord-keep-3']);
    expect(deletedCount).toBe(2);
    expect(mergeWithFallbackOrders([o1, o2, o3])).toHaveLength(0);
  });

  it('requires password 15112026 (including Arabic numerals) for single and bulk order deletion', async () => {
    expect(verifyOrderDeletionPassword('15112026')).toBe(true);
    expect(verifyOrderDeletionPassword(' 15112026 ')).toBe(true);
    expect(verifyOrderDeletionPassword('١٥١١٢٠٢٦')).toBe(true);
    expect(verifyOrderDeletionPassword('')).toBe(false);
    expect(verifyOrderDeletionPassword('12345678')).toBe(false);
    expect(verifyOrderDeletionPassword('15112025')).toBe(false);

    const o1 = makeOrder({ id: 'ord-pw-1', orderNumber: 'ORDK-PW-1' });
    const o2 = makeOrder({ id: 'ord-pw-2', orderNumber: 'ORDK-PW-2' });
    const o3 = makeOrder({ id: 'ord-pw-3', orderNumber: 'ORDK-PW-3' });
    saveMemoryFallbackOrder(o1);
    saveMemoryFallbackOrder(o2);
    saveMemoryFallbackOrder(o3);

    await expect(deleteOrderWithPassword('ord-pw-1', '')).rejects.toThrow(
      'كلمة مرور الحذف غير صحيحة'
    );
    await expect(deleteOrderWithPassword('ord-pw-1', '00000000')).rejects.toThrow(
      'كلمة مرور الحذف غير صحيحة'
    );
    await expect(
      deleteOrdersBulkWithPassword(['ord-pw-2', 'ord-pw-3'], 'wrong')
    ).rejects.toThrow('كلمة مرور الحذف غير صحيحة');

    // None of the orders should have been deleted yet
    expect(mergeWithFallbackOrders([o1, o2, o3]).map((o) => o.id)).toEqual([
      'ord-pw-1',
      'ord-pw-2',
      'ord-pw-3',
    ]);

    // Correct ASCII password deletes single order
    await expect(deleteOrderWithPassword('ord-pw-1', '15112026')).resolves.toBe(true);
    expect(mergeWithFallbackOrders([o1, o2, o3]).map((o) => o.id)).toEqual([
      'ord-pw-2',
      'ord-pw-3',
    ]);

    // Correct Arabic-digit password deletes remaining orders in bulk
    await expect(
      deleteOrdersBulkWithPassword(['ord-pw-2', 'ord-pw-3'], '١٥١١٢٠٢٦')
    ).resolves.toBe(2);
    expect(mergeWithFallbackOrders([o1, o2, o3])).toHaveLength(0);
  });

  it('calculates todayRevenue and todayAvgOrder strictly from deliveryFee of today delivered orders', () => {
    const fixedNow = new Date(2026, 11, 10, 14, 0, 0).getTime();
    const todayIso = new Date(2026, 11, 10, 10, 0, 0).toISOString();
    const yesterdayIso = new Date(2026, 11, 9, 20, 0, 0).toISOString();

    const stats = computeTodayAdminStats(
      [
        makeOrder({
          id: 'today-del-1',
          status: 'delivered',
          subtotal: 300,
          deliveryFee: 20,
          total: 320,
          createdAt: todayIso,
        }),
        makeOrder({
          id: 'today-del-2',
          status: 'delivered',
          subtotal: 150,
          deliveryFee: 10,
          total: 160,
          createdAt: todayIso,
        }),
        makeOrder({
          id: 'today-active',
          status: 'preparing',
          subtotal: 500,
          deliveryFee: 25,
          total: 525,
          createdAt: todayIso,
        }),
        makeOrder({
          id: 'today-cancelled',
          status: 'cancelled',
          subtotal: 200,
          deliveryFee: 30,
          total: 230,
          createdAt: todayIso,
        }),
        makeOrder({
          id: 'yesterday-del',
          status: 'delivered',
          subtotal: 400,
          deliveryFee: 50,
          total: 450,
          createdAt: yesterdayIso,
        }),
      ],
      fixedNow
    );

    expect(stats.completedTodayCount).toBe(2);
    expect(stats.todayRevenue).toBe(30); // 20 + 10 delivery fees only
    expect(stats.todayAvgOrder).toBe(15); // Math.round(30 / 2)
  });

  it('throws and does NOT hide order locally when Firestore deleteDoc fails (e.g. permission-denied or offline)', async () => {
    const { deleteDoc } = await import('firebase/firestore');
    const mockedDeleteDoc = vi.mocked(deleteDoc);
    const o1 = makeOrder({ id: 'ord-perm-fail', orderNumber: 'ORDK-FAIL-1' });
    saveMemoryFallbackOrder(o1, { fromFirestore: true });

    mockedDeleteDoc.mockRejectedValueOnce(
      Object.assign(new Error('Missing or insufficient permissions'), {
        code: 'permission-denied',
      })
    );

    await expect(deleteOrderById('ord-perm-fail')).rejects.toThrow('ليس لديك صلاحية حذف الطلبات');
    // Must STILL appear locally so UI does not pretend it was deleted on another device
    expect(mergeWithFallbackOrders([o1]).map((o) => o.id)).toEqual(['ord-perm-fail']);

    mockedDeleteDoc.mockRejectedValueOnce(new Error('network-error'));
    await expect(deleteOrdersBulk(['ord-perm-fail'])).rejects.toThrow('تعذر حذف الطلب من قاعدة البيانات');
    expect(mergeWithFallbackOrders([o1]).map((o) => o.id)).toEqual(['ord-perm-fail']);
  });

  it('prunes stale Firestore-cached orders when an authoritative remote snapshot omits them (deleted from another device)', async () => {
    const { markOrderPendingLocalSync } = await import('../services/orderHelpers');
    const deletedOnOtherDevice = makeOrder({ id: 'ord-remote-deleted', orderNumber: 'ORDK-R1' });
    const stillActive = makeOrder({ id: 'ord-remote-active', orderNumber: 'ORDK-R2' });
    const offlinePending = makeOrder({ id: 'ord-offline-pending', orderNumber: 'ORDK-P1' });

    // Device 2 previously synced both remote orders from Firestore
    saveMemoryFallbackOrder(deletedOnOtherDevice, { fromFirestore: true });
    saveMemoryFallbackOrder(stillActive, { fromFirestore: true });
    // Plus a newly created offline order not yet synced
    markOrderPendingLocalSync(offlinePending.id);
    saveMemoryFallbackOrder(offlinePending);

    // Authoritative snapshot arrives after Device 1 deleted 'ord-remote-deleted'
    const reconciled = mergeWithFallbackOrders([stillActive], undefined, {
      authoritativeRemote: true,
    });

    expect(reconciled.map((o) => o.id)).toEqual(['ord-remote-active', 'ord-offline-pending']);
    expect(reconciled.some((o) => o.id === 'ord-remote-deleted')).toBe(false);

    // Subsequent offline/local merges also must NOT resurrect 'ord-remote-deleted'
    expect(mergeWithFallbackOrders([]).some((o) => o.id === 'ord-remote-deleted')).toBe(false);
  });
});
