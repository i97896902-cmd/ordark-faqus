/**
 * Finding 1 of SECURITY_AUDIT.md.
 *
 * /api/create-order used to answer HTTP 200 with a fabricated order (and a
 * delivery PIN) whenever the Firestore write did not happen, so a customer
 * could be told the order was placed while nothing was stored and no admin
 * ever saw it. These tests describe the contract we want: the route either
 * stores the order or reports that it did not.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';
import createOrderHandler, { resetCreateOrderMemoryState } from '../../api/create-order';
import { SERVER_MESSAGES } from '../../api/_messages';

const mockFirestoreDocs = new Map<string, Record<string, unknown>>();
let mockHasServiceAccount = false;
let mockTransactionFailure: Error | null = null;

let mockCurrentToken = {
  uid: 'cust-write-failure',
  email: 'cust1@orderak.app',
  email_verified: true,
  firebase: { sign_in_provider: 'password' as const },
};

function createMockFirestore() {
  const docRef = (col: string, id: string) => ({
    id,
    path: `${col}/${id}`,
    async get() {
      const data = mockFirestoreDocs.get(`${col}/${id}`);
      return { id, exists: Boolean(data), data: () => (data ? { ...data } : undefined) };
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

  const queryFor = (colName: string, field?: string, value?: unknown) => ({
    async get() {
      const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
      for (const [k, v] of mockFirestoreDocs.entries()) {
        if (!k.startsWith(`${colName}/`)) continue;
        if (field !== undefined && v[field] !== value) continue;
        docs.push({ id: k.slice(colName.length + 1), data: () => ({ ...v }) });
      }
      return {
        empty: docs.length === 0,
        docs,
        size: docs.length,
        forEach: (cb: (doc: { id: string; data: () => Record<string, unknown> }) => void) =>
          docs.forEach(cb),
      };
    },
  });

  return {
    collection(colName: string) {
      return {
        doc(id = `auto_${Math.random().toString(36).slice(2, 10)}`) {
          return docRef(colName, id);
        },
        where(field: string, _op: string, value: unknown) {
          const query = queryFor(colName, field, value);
          return { limit: () => query, get: query.get };
        },
        limit() {
          return queryFor(colName);
        },
        get() {
          return queryFor(colName).get();
        },
      };
    },
    async getAll(...refs: Array<{ get: () => Promise<unknown> }>) {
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
      if (mockTransactionFailure) throw mockTransactionFailure;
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
      return updateFn(tx);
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

type TestRes = ServerResponse & {
  status: (code: number) => TestRes;
  json: (body: unknown) => void;
};

function createMockReqRes(body: unknown, idempotencyKey: string) {
  let statusCode = 200;
  let jsonBody: Record<string, unknown> = {};

  const req = {
    method: 'POST',
    url: '/api/create-order',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer mock-valid-token',
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
      'idempotency-key': idempotencyKey,
    },
    socket: { remoteAddress: '127.0.0.1' },
    body,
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
  } as unknown as TestRes;

  return { req, res, getStatus: () => statusCode, getJson: () => jsonBody };
}

const orderBody = () => ({
  storeId: 'store-doner-ali',
  items: [{ productId: 'doner-ali-1', quantity: 1 }],
  deliveryAddress: 'فاقوس - شارع كفر العدوي - بجوار كافيه 9A',
  customerName: 'عميل اختبار',
  customerPhone: '01012345678',
  paymentMethod: 'cash_on_delivery',
});

const storedOrders = () =>
  Array.from(mockFirestoreDocs.keys()).filter((k) => k.startsWith('orders/'));

beforeEach(() => {
  mockFirestoreDocs.clear();
  resetCreateOrderMemoryState();
  mockHasServiceAccount = false;
  mockTransactionFailure = null;
  mockCurrentToken = {
    uid: 'cust-write-failure',
    email: 'cust1@orderak.app',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  };
});

describe('create-order never reports an order it did not store', () => {
  it('answers 503, not a fake order, when the Firestore transaction fails', async () => {
    mockHasServiceAccount = true;
    mockTransactionFailure = new Error('UNAVAILABLE: transaction failed');

    const { req, res, getStatus, getJson } = createMockReqRes(orderBody(), 'idem_tx_fail');
    await createOrderHandler(req, res);

    expect(getStatus()).toBe(503);
    expect(getJson().error).toBe(SERVER_MESSAGES.INTERNAL_ORDER_ERROR);
    expect(getJson().order).toBeUndefined();
    expect(storedOrders()).toEqual([]);
  });

  it('answers 503 when the server has no Admin SDK credentials to write with', async () => {
    mockHasServiceAccount = false;

    const { req, res, getStatus, getJson } = createMockReqRes(orderBody(), 'idem_no_sa');
    await createOrderHandler(req, res);

    expect(getStatus()).toBe(503);
    expect(getJson().persistedOnServer).not.toBe(false);
    expect(getJson().order).toBeUndefined();
  });

  it('still stores the order and answers 200 when the write succeeds', async () => {
    mockHasServiceAccount = true;

    const { req, res, getStatus, getJson } = createMockReqRes(orderBody(), 'idem_ok');
    await createOrderHandler(req, res);

    expect(getStatus()).toBe(200);
    expect(getJson().persistedOnServer).toBe(true);
    expect(storedOrders()).toHaveLength(1);
    const order = getJson().order as Record<string, unknown>;
    expect(order).toBeDefined();
    expect(order.deliveryPin).toMatch(/^\d{4}$/);
  });

  it('reports a replayed idempotent request as persisted, so the client does not re-create it', async () => {
    mockHasServiceAccount = true;

    const first = createMockReqRes(orderBody(), 'idem_replay');
    await createOrderHandler(first.req, first.res);
    expect(first.getStatus()).toBe(200);

    const second = createMockReqRes(orderBody(), 'idem_replay');
    await createOrderHandler(second.req, second.res);

    expect(second.getStatus()).toBe(200);
    expect(second.getJson().idempotentReplay).toBe(true);
    expect(second.getJson().persistedOnServer).toBe(true);
    expect(storedOrders()).toHaveLength(1);
  });
});
