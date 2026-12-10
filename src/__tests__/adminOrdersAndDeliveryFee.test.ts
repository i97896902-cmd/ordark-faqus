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
  mergeWithFallbackOrders,
  saveMemoryFallbackOrder,
} from '../services/orderService';
import { confirmOrderAndSetDeliveryFee } from '../services/adminService';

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
});
