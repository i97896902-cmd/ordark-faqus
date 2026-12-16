import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';
import createOrderHandler, { resetCreateOrderMemoryState } from '../../api/create-order';
import walletHandler from '../../api/wallet';
import verifyPinHandler from '../../api/verify-delivery-pin';
import orderPinHandler from '../../api/order-pin';
import {
  hashDeliveryPin,
  verifyDeliveryPinHash,
  generatePinSalt,
  isVerifiedAdmin,
} from '../../api/_admin';
import { SERVER_MESSAGES } from '../../api/_messages';

// Shared in-memory mock Firestore store to verify server-side persistence across requests
const mockFirestoreDocs = new Map<string, Record<string, unknown>>();
let mockCurrentToken: {
  uid: string;
  email?: string;
  email_verified?: boolean;
  admin?: boolean;
  role?: string;
  firebase?: { sign_in_provider?: string };
} = {
  uid: 'cust-audit-1',
  email: 'cust1@orderak.app',
  email_verified: true,
  firebase: { sign_in_provider: 'password' },
};

let mockHasServiceAccount = false;

function createMockFirestore() {
  const docRef = (col: string, id: string) => ({
    id,
    path: `${col}/${id}`,
    async get() {
      const data = mockFirestoreDocs.get(`${col}/${id}`);
      return {
        id,
        exists: Boolean(data),
        data: () => (data ? { ...data } : undefined),
      };
    },
    async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
      const existing = mockFirestoreDocs.get(`${col}/${id}`) || {};
      mockFirestoreDocs.set(`${col}/${id}`, opts?.merge ? { ...existing, ...data } : { ...data });
    },
    async update(data: Record<string, unknown>) {
      const existing = mockFirestoreDocs.get(`${col}/${id}`) || {};
      mockFirestoreDocs.set(`${col}/${id}`, { ...existing, ...data });
    },
  });

  // Simple mutex so concurrent runTransaction calls in Promise.all execute atomically
  let txChain = Promise.resolve();

  return {
    collection(colName: string) {
      return {
        doc(id = `auto_${Math.random().toString(36).slice(2, 10)}`) {
          return docRef(colName, id);
        },
        where(field: string, _op: string, val: unknown) {
          return {
            limit() {
              return {
                async get() {
                  const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
                  for (const [k, v] of mockFirestoreDocs.entries()) {
                    if (k.startsWith(`${colName}/`) && v[field] === val) {
                      docs.push({
                        id: k.slice(colName.length + 1),
                        data: () => ({ ...v }),
                      });
                    }
                  }
                  return {
                    empty: docs.length === 0,
                    docs,
                    size: docs.length,
                    forEach: (
                      cb: (doc: { id: string; data: () => Record<string, unknown> }) => void
                    ) => docs.forEach(cb),
                  };
                },
              };
            },
          };
        },
        // Collection-level query used for the discounts read in /api/create-order.
        limit() {
          return {
            async get() {
              const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
              for (const [k, v] of mockFirestoreDocs.entries()) {
                if (k.startsWith(`${colName}/`)) {
                  docs.push({ id: k.slice(colName.length + 1), data: () => ({ ...v }) });
                }
              }
              return {
                empty: docs.length === 0,
                docs,
                size: docs.length,
                forEach: (
                  cb: (doc: { id: string; data: () => Record<string, unknown> }) => void
                ) => docs.forEach(cb),
              };
            },
          };
        },
      };
    },
    async getAll(...refs: Array<{ id: string; get: () => Promise<unknown> }>) {
      return Promise.all(refs.map((r) => r.get()));
    },
    async runTransaction<T>(
      updateFn: (tx: {
        get: (ref: ReturnType<typeof docRef>) => ReturnType<ReturnType<typeof docRef>['get']>;
        set: (
          ref: ReturnType<typeof docRef>,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => void;
        update: (ref: ReturnType<typeof docRef>, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const prev = txChain;
      let release!: () => void;
      txChain = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      try {
        const tx = {
          get: (ref: ReturnType<typeof docRef>) => ref.get(),
          set: (
            ref: ReturnType<typeof docRef>,
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            void ref.set(data, opts);
          },
          update: (ref: ReturnType<typeof docRef>, data: Record<string, unknown>) => {
            void ref.update(data);
          },
        };
        return await updateFn(tx);
      } finally {
        release();
      }
    },
  };
}

vi.mock('../../api/_admin', async () => {
  const actual = await vi.importActual<typeof import('../../api/_admin')>('../../api/_admin');
  return {
    ...actual,
    verifyOriginAndCors: vi.fn(() => true),
    verifyAppCheckToken: vi.fn(async () => true),
    checkRateLimit: vi.fn(async () => true),
    hasServiceAccountCredentials: vi.fn(() => mockHasServiceAccount),
    verifyBearerToken: vi.fn(async () => mockCurrentToken),
    getAdminServices: vi.fn(() => ({
      adminDb: createMockFirestore(),
      adminAuth: {},
      adminAppCheck: {},
    })),
    writeAuditLog: vi.fn(async () => undefined),
  };
});

function createMockReqRes(params: {
  method?: string;
  url?: string;
  body?: unknown;
  headers?: Record<string, string>;
}) {
  let statusCode = 200;
  let jsonBody: Record<string, unknown> = {};

  const req = {
    method: params.method || 'POST',
    url: params.url || '/api/test',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer mock-valid-token',
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      ...(params.headers || {}),
    },
    socket: { remoteAddress: '127.0.0.1' },
    body: params.body,
  } as unknown as IncomingMessage & { body?: unknown };

  const res = {
    setHeader: vi.fn(),
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      jsonBody = (payload || {}) as Record<string, unknown>;
    },
  } as unknown as ServerResponse & {
    status: (code: number) => ServerResponse;
    json: (body: unknown) => void;
  };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
  };
}

describe('Round 2 Security Audit — Part 1.1: /api/create-order Server Protections', () => {
  beforeEach(() => {
    mockFirestoreDocs.clear();
    resetCreateOrderMemoryState();
    mockHasServiceAccount = false;
    mockCurrentToken = {
      uid: 'cust-audit-1',
      email: 'cust1@orderak.app',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    };
  });

  it('rejects an order below store minOrder sent directly to /api/create-order (bypassing CheckoutPage)', async () => {
    const { INITIAL_PRODUCTS } = await import('../data/initialData');
    // store-doner-ali has minOrder = 60 EGP. Pick any item from store-doner-ali with price < 60 EGP (e.g. תومية = 15 EGP)
    const cheapItem = INITIAL_PRODUCTS.find(
      (p) => p.storeId === 'store-doner-ali' && p.price < 60
    )!;
    expect(cheapItem).toBeDefined();

    const { req, res, getStatus, getJson } = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [{ productId: cheapItem.id, quantity: 1 }],
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        paymentMethod: 'cash_on_delivery',
      },
    });

    await createOrderHandler(req, res as never);
    expect(getStatus()).toBe(400);
    expect(String(getJson().error)).toContain('60');
  });

  it('enforces FIRST50 coupon strictly ONCE per user even with different idempotency keys', async () => {
    // Runs on the Firestore path: that is where the one-time redemption is recorded
    // (coupon_redemptions). The in-memory fallback this test used to rely on was
    // removed with the stateless order path.
    mockHasServiceAccount = true;
    // 1st order with FIRST50 (doner-ali-1 = 160 * 2 = 320 EGP >= 200 EGP) -> succeeds with 50 EGP discount
    const call1 = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [{ productId: 'doner-ali-1', quantity: 2 }], // 160 * 2 = 320 EGP
        couponCode: 'FIRST50',
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        idempotencyKey: 'idem_first50_attempt_1',
      },
    });
    await createOrderHandler(call1.req, call1.res as never);
    expect(call1.getStatus()).toBe(200);
    const order1 = call1.getJson().order as Record<string, unknown>;
    expect(order1.subtotal).toBe(320);
    expect(order1.discount).toBe(50);
    expect(order1.deliveryFee).toBe(0);
    expect(order1.total).toBe(320 - 50);

    // 2nd order by the SAME user with FIRST50 and a DIFFERENT idempotency key -> rejected with 400
    const call2 = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [{ productId: 'doner-ali-1', quantity: 2 }],
        couponCode: 'FIRST50',
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        idempotencyKey: 'idem_first50_attempt_2',
      },
    });
    await createOrderHandler(call2.req, call2.res as never);
    expect(call2.getStatus()).toBe(400);
    expect(call2.getJson().error).toBe(SERVER_MESSAGES.COUPON_FIRST50_USED);
  });

  it('rejects client-manipulated price fields and calculates totals strictly from server catalog', async () => {
    // Attempt 1: Inject price: 1 inside item -> rejected by Zod .strict() with HTTP 400
    const tamperedItemCall = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [{ productId: 'doner-ali-16', quantity: 1, price: 1 }],
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
      },
    });
    await createOrderHandler(tamperedItemCall.req, tamperedItemCall.res as never);
    expect(tamperedItemCall.getStatus()).toBe(400);

    // Attempt 2: Inject total: 5 at top level -> rejected by Zod .strict() with HTTP 400
    const tamperedTotalCall = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [{ productId: 'doner-ali-16', quantity: 1 }],
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
        total: 5,
      },
    });
    await createOrderHandler(tamperedTotalCall.req, tamperedTotalCall.res as never);
    expect(tamperedTotalCall.getStatus()).toBe(400);
  });

  it('rejects duplicate productId entries whose combined quantity exceeds MAX_QUANTITY_PER_ITEM (50)', async () => {
    const dupQtyCall = createMockReqRes({
      body: {
        storeId: 'store-doner-ali',
        items: [
          { productId: 'doner-ali-1', quantity: 30 },
          { productId: 'doner-ali-1', quantity: 25 }, // 30 + 25 = 55 > 50
        ],
        customerName: 'إبراهيم محمد',
        customerPhone: '01034034220',
        deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
      },
    });
    await createOrderHandler(dupQtyCall.req, dupQtyCall.res as never);
    expect(dupQtyCall.getStatus()).toBe(400);
  });

  it('deduplicates concurrent requests with the same idempotencyKey via mutex lock', async () => {
    // A replay can only be recognised if the first order was really stored.
    mockHasServiceAccount = true;
    const payload = {
      storeId: 'store-doner-ali',
      items: [{ productId: 'doner-ali-16', quantity: 1 }], // 110 EGP
      customerName: 'إبراهيم محمد',
      customerPhone: '01034034220',
      deliveryAddress: 'فاقوس - شارع الدروس بجوار المحطة',
      idempotencyKey: 'concurrent_idem_key_999',
    };

    const reqA = createMockReqRes({ body: payload });
    const reqB = createMockReqRes({ body: payload });

    await Promise.all([
      createOrderHandler(reqA.req, reqA.res as never),
      createOrderHandler(reqB.req, reqB.res as never),
    ]);

    expect(reqA.getStatus()).toBe(200);
    expect(reqB.getStatus()).toBe(200);

    const orderA = reqA.getJson().order as Record<string, unknown>;
    const orderB = reqB.getJson().order as Record<string, unknown>;

    // Both concurrent calls return the exact same order ID, order number, and PIN
    expect(orderA.id).toBe(orderB.id);
    expect(orderA.orderNumber).toBe(orderB.orderNumber);
    expect(orderA.deliveryPin).toBe(orderB.deliveryPin);

    // Exactly one of them is marked as idempotentReplay: true
    const replays = [reqA.getJson().idempotentReplay, reqB.getJson().idempotentReplay];
    expect(replays).toContain(false);
    expect(replays).toContain(true);
  });
});

describe('Round 2 Security Audit — Part 1.2: /api/wallet RBAC, Idempotency & Input Bounds', () => {
  beforeEach(() => {
    mockFirestoreDocs.clear();
    mockHasServiceAccount = true;
    mockCurrentToken = {
      uid: 'cust-wallet-1',
      email: 'cust1@orderak.app',
      email_verified: true,
      admin: false,
      firebase: { sign_in_provider: 'password' },
    };
  });

  it('forbids a regular customer from calling topup on their own wallet (HTTP 403)', async () => {
    const { req, res, getStatus, getJson } = createMockReqRes({
      body: {
        action: 'topup',
        targetUserId: 'cust-wallet-1',
        amount: 500,
        idempotencyKey: 'self_topup_hack_01',
      },
    });

    await walletHandler(req, res as never);
    expect(getStatus()).toBe(403);
    expect(getJson().error).toBe(SERVER_MESSAGES.FORBIDDEN_ADMIN);
  });

  it('grants cashback ONLY for a delivered order owned by targetUserId and only ONCE per orderId', async () => {
    // Seed an order in 'preparing' state owned by cust-wallet-1
    mockFirestoreDocs.set('orders/ord-cashback-1', {
      id: 'ord-cashback-1',
      orderNumber: 'ORDK-2026-1005',
      customerId: 'cust-wallet-1',
      status: 'preparing',
      subtotal: 300,
      total: 315,
    });

    // Switch caller to verified Admin
    mockCurrentToken = {
      uid: 'admin-uid-1',
      email: 'ibrahim.m.dev2@gmail.com',
      email_verified: true,
      admin: true,
    };

    // 1. Attempt cashback while order is still 'preparing' -> HTTP 400
    const callPreparing = createMockReqRes({
      body: {
        action: 'cashback',
        orderId: 'ord-cashback-1',
        targetUserId: 'cust-wallet-1',
      },
    });
    await walletHandler(callPreparing.req, callPreparing.res as never);
    expect(callPreparing.getStatus()).toBe(400);

    // 2. Mark order as 'delivered', but pass wrong targetUserId -> HTTP 400
    mockFirestoreDocs.set('orders/ord-cashback-1', {
      ...mockFirestoreDocs.get('orders/ord-cashback-1')!,
      status: 'delivered',
    });

    const callWrongUser = createMockReqRes({
      body: {
        action: 'cashback',
        orderId: 'ord-cashback-1',
        targetUserId: 'cust-other-999',
      },
    });
    await walletHandler(callWrongUser.req, callWrongUser.res as never);
    expect(callWrongUser.getStatus()).toBe(400);

    // 3. Valid cashback for delivered order & matching owner -> 5% of 300 = 15 EGP
    const callValid1 = createMockReqRes({
      body: {
        action: 'cashback',
        orderId: 'ord-cashback-1',
        targetUserId: 'cust-wallet-1',
      },
    });
    await walletHandler(callValid1.req, callValid1.res as never);
    expect(callValid1.getStatus()).toBe(200);
    expect(callValid1.getJson().alreadyProcessed).toBe(false);
    expect(callValid1.getJson().cashbackAmount).toBe(15);
    expect(callValid1.getJson().balance).toBe(15);

    // 4. Duplicate cashback call for the same orderId -> idempotent (alreadyProcessed: true, balance still 15)
    const callValid2 = createMockReqRes({
      body: {
        action: 'cashback',
        orderId: 'ord-cashback-1',
        targetUserId: 'cust-wallet-1',
      },
    });
    await walletHandler(callValid2.req, callValid2.res as never);
    expect(callValid2.getStatus()).toBe(200);
    expect(callValid2.getJson().alreadyProcessed).toBe(true);
    expect(callValid2.getJson().balance).toBe(15);
  });

  it('grants welcome bonus (50 EGP) strictly once even when two requests arrive concurrently', async () => {
    const req1 = createMockReqRes({ body: { action: 'grant_welcome' } });
    const req2 = createMockReqRes({ body: { action: 'grant_welcome' } });

    await Promise.all([
      walletHandler(req1.req, req1.res as never),
      walletHandler(req2.req, req2.res as never),
    ]);

    expect(req1.getStatus()).toBe(200);
    expect(req2.getStatus()).toBe(200);

    const grants = [req1.getJson().granted, req2.getJson().granted];
    expect(grants).toContain(true);
    expect(grants).toContain(false);

    // Final user walletBalance in Firestore must be 50 EGP (not 100 EGP)
    expect(mockFirestoreDocs.get('users/cust-wallet-1')?.walletBalance).toBe(50);
  });

  it('rejects negative, sub-piastre (0.0001), or >5000 amounts in wallet API', async () => {
    mockCurrentToken = {
      uid: 'admin-uid-1',
      email: 'ibrahim.m.dev2@gmail.com',
      email_verified: true,
      admin: true,
    };

    for (const badAmount of [-50, 0, 0.0001, 10.999, 5001]) {
      const { req, res, getStatus } = createMockReqRes({
        body: {
          action: 'topup',
          targetUserId: 'cust-wallet-1',
          amount: badAmount,
          idempotencyKey: 'idem_topup_test_123',
        },
      });
      await walletHandler(req, res as never);
      expect(getStatus()).toBe(400);
    }
  });
});

describe('Round 2 Security Audit — Part 1.3: /api/verify-delivery-pin & /api/order-pin', () => {
  beforeEach(() => {
    mockFirestoreDocs.clear();
    mockHasServiceAccount = true;
  });

  it('persists PIN brute-force counter in Firestore (orders_private), locks after 5 failed attempts for 15 minutes, and blocks even the correct PIN while locked', async () => {
    const correctPin = '4829';
    const salt = generatePinSalt();
    const deliveryPinHash = hashDeliveryPin(correctPin, salt);

    mockFirestoreDocs.set('orders/ord-pin-1', {
      id: 'ord-pin-1',
      customerId: 'cust-1',
      status: 'out_for_delivery',
      paymentStatus: 'unpaid',
      statusHistory: [],
    });

    mockFirestoreDocs.set('orders_private/ord-pin-1', {
      orderId: 'ord-pin-1',
      customerId: 'cust-1',
      salt,
      deliveryPinHash,
      customerPinView: correctPin,
      pinAttempts: 0,
      lockedUntil: null,
    });

    // Non-admin user cannot verify delivery PIN -> HTTP 403
    mockCurrentToken = {
      uid: 'cust-1',
      role: 'customer',
      email_verified: true,
    };
    const unauthorizedAttempt = createMockReqRes({
      body: { orderId: 'ord-pin-1', pin: correctPin },
    });
    await verifyPinHandler(unauthorizedAttempt.req, unauthorizedAttempt.res as never);
    expect(unauthorizedAttempt.getStatus()).toBe(403);

    // Switch to verified Admin
    mockCurrentToken = {
      uid: 'admin-1',
      email: 'ibrahim.m.dev2@gmail.com',
      email_verified: true,
      admin: true,
    };

    // Attempts 1..4 with wrong PIN -> HTTP 400 and pinAttempts increments in Firestore
    for (let i = 1; i <= 4; i++) {
      const attempt = createMockReqRes({
        body: { orderId: 'ord-pin-1', pin: '0000' },
      });
      await verifyPinHandler(attempt.req, attempt.res as never);
      expect(attempt.getStatus()).toBe(400);
      expect(mockFirestoreDocs.get('orders_private/ord-pin-1')?.pinAttempts).toBe(i);
    }

    // Attempt 5 with wrong PIN -> triggers 15-minute lockout and returns HTTP 429
    const attempt5 = createMockReqRes({
      body: { orderId: 'ord-pin-1', pin: '0000' },
    });
    await verifyPinHandler(attempt5.req, attempt5.res as never);
    expect(attempt5.getStatus()).toBe(429);
    expect(attempt5.getJson().error).toBe(SERVER_MESSAGES.PIN_LOCKED);

    const privateAfter5 = mockFirestoreDocs.get('orders_private/ord-pin-1')!;
    expect(privateAfter5.pinAttempts).toBe(5);
    expect(typeof privateAfter5.lockedUntil).toBe('string');

    // Attempt 6 with the CORRECT PIN while locked -> still rejected with HTTP 429!
    const attempt6CorrectWhileLocked = createMockReqRes({
      body: { orderId: 'ord-pin-1', pin: correctPin },
    });
    await verifyPinHandler(
      attempt6CorrectWhileLocked.req,
      attempt6CorrectWhileLocked.res as never
    );
    expect(attempt6CorrectWhileLocked.getStatus()).toBe(429);
    expect(mockFirestoreDocs.get('orders/ord-pin-1')?.status).toBe('out_for_delivery');
  });

  it('verifies scrypt key-stretched PIN hashes accurately and rejects wrong PINs or salts', () => {
    const salt = generatePinSalt();
    const hash = hashDeliveryPin('7391', salt);
    expect(hash).toHaveLength(64); // 32 bytes hex
    expect(verifyDeliveryPinHash('7391', salt, hash)).toBe(true);
    expect(verifyDeliveryPinHash('7392', salt, hash)).toBe(false);
    expect(verifyDeliveryPinHash('7391', 'wrong-salt', hash)).toBe(false);
  });

  it('restricts /api/order-pin strictly to the order owner (rejects other customers and admins)', async () => {
    mockFirestoreDocs.set('orders/ord-secret-pin', {
      id: 'ord-secret-pin',
      customerId: 'owner-cust-1',
      status: 'out_for_delivery',
    });
    mockFirestoreDocs.set('orders_private/ord-secret-pin', {
      orderId: 'ord-secret-pin',
      customerId: 'owner-cust-1',
      customerPinView: '9182',
    });

    // 1. Another customer -> 403
    mockCurrentToken = { uid: 'other-cust-2', email_verified: true };
    const otherCustCall = createMockReqRes({
      method: 'GET',
      url: '/api/order-pin?orderId=ord-secret-pin',
    });
    await orderPinHandler(otherCustCall.req, otherCustCall.res as never);
    expect(otherCustCall.getStatus()).toBe(403);

    // 2. Admin who is not the customer -> 403
    mockCurrentToken = { uid: 'admin-1', admin: true, email_verified: true };
    const adminCall = createMockReqRes({
      method: 'GET',
      url: '/api/order-pin?orderId=ord-secret-pin',
    });
    await orderPinHandler(adminCall.req, adminCall.res as never);
    expect(adminCall.getStatus()).toBe(403);

    // 4. Actual owner customer -> 200 with deliveryPin
    mockCurrentToken = { uid: 'owner-cust-1', email_verified: true };
    const ownerCall = createMockReqRes({
      method: 'GET',
      url: '/api/order-pin?orderId=ord-secret-pin',
    });
    await orderPinHandler(ownerCall.req, ownerCall.res as never);
    expect(ownerCall.getStatus()).toBe(200);
    expect(ownerCall.getJson().deliveryPin).toBe('9182');
  });

  it('recognizes verified info.orderlek@gmail.com as admin while rejecting unverified or non-admin accounts', () => {
    expect(
      isVerifiedAdmin({
        email: 'info.orderlek@gmail.com',
        email_verified: true,
      } as never)
    ).toBe(true);

    expect(
      isVerifiedAdmin({
        email: 'INFO.ORDERLEK@GMAIL.COM',
        email_verified: true,
      } as never)
    ).toBe(true);

    expect(
      isVerifiedAdmin({
        email: 'info.orderlek@gmail.com',
        email_verified: false,
      } as never)
    ).toBe(false);

    expect(
      isVerifiedAdmin({
        email: 'customer@gmail.com',
        email_verified: true,
      } as never)
    ).toBe(false);
  });
});
