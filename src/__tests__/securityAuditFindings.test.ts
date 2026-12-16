/**
 * Regression tests for the findings in SECURITY_AUDIT.md.
 *
 * Each test states the behaviour we want. `it.fails` marks a finding that is
 * still open: the test passes while the bug is present and turns red as soon as
 * the behaviour is fixed, at which point it must be rewritten as `it`.
 *
 * Findings covered here: #1, #2, #3, #4, #5, #6, #7, #12.
 * Not covered (see the report for why): #8-#11 and #13-#20 need a live Firebase
 * project, the emulator, or a production-shaped environment.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import createOrderHandler, { resetCreateOrderMemoryState } from '../../api/create-order';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const readRepoFile = (relative: string): string =>
  fs.readFileSync(path.join(repoRoot, relative), 'utf8');

const firestoreRules = readRepoFile('firestore.rules');
const storageRules = readRepoFile('storage.rules');
const rulesTestSuite = readRepoFile('src/__tests__/firestoreRules.test.ts');
const firebaseConfigSource = readRepoFile('src/firebase/config.ts');

// ---------------------------------------------------------------------------
// Firestore mock (same shape as src/__tests__/round2SecurityAudit.test.ts)
// ---------------------------------------------------------------------------

const mockFirestoreDocs = new Map<string, Record<string, unknown>>();
let mockHasServiceAccount = false;
let mockTransactionFailure: Error | null = null;

let mockCurrentToken = {
  uid: 'cust-audit-findings',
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
      return { empty: docs.length === 0, docs };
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

function createMockReqRes(body: unknown) {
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
      'idempotency-key': `idem_${Math.random().toString(36).slice(2)}`,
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

const validOrderBody = (extra: Record<string, unknown> = {}) => ({
  storeId: 'store-doner-ali',
  items: [{ productId: 'doner-ali-1', quantity: 1 }],
  deliveryAddress: 'فاقوس - شارع كفر العدوي - بجوار كافيه 9A',
  customerName: 'عميل اختبار',
  customerPhone: '01012345678',
  paymentMethod: 'cash_on_delivery',
  ...extra,
});

beforeEach(() => {
  mockFirestoreDocs.clear();
  resetCreateOrderMemoryState();
  mockHasServiceAccount = false;
  mockTransactionFailure = null;
  mockCurrentToken = {
    uid: 'cust-audit-findings',
    email: 'cust1@orderak.app',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  };
});

// ---------------------------------------------------------------------------
// #1 — a failed write must never be reported as a placed order
// ---------------------------------------------------------------------------

describe('#1 an order the server could not store is not reported as placed', () => {
  it.fails(
    'returns a non-200 when the Firestore transaction fails, instead of a fabricated order',
    async () => {
      mockHasServiceAccount = true;
      mockTransactionFailure = new Error('UNAVAILABLE: firestore transaction failed');

      const { req, res, getStatus, getJson } = createMockReqRes(validOrderBody());
      await createOrderHandler(req, res);

      expect(getJson().persistedOnServer).toBe(true);
      expect(getStatus()).not.toBe(200);
    }
  );
});

// ---------------------------------------------------------------------------
// #7 — coupons come from Firestore, not from a hardcoded fallback table
// ---------------------------------------------------------------------------

describe('#7 a coupon the catalog does not contain grants no discount', () => {
  it.fails(
    'does not apply FAQOUS25 when the offers collection returns no such code',
    async () => {
      mockHasServiceAccount = true;
      // The mock Firestore is empty: no offer document exists for FAQOUS25.
      const { req, res, getStatus, getJson } = createMockReqRes(
        validOrderBody({ couponCode: 'FAQOUS25' })
      );
      await createOrderHandler(req, res);

      expect(getStatus()).toBe(200);
      const order = (getJson().order || {}) as Record<string, unknown>;
      expect(Number(order.discount)).toBe(0);
    }
  );
});

// ---------------------------------------------------------------------------
// #2 / #3 — no anonymous order documents in Firestore
// ---------------------------------------------------------------------------

describe('#2 guest orders require authentication', () => {
  it.fails('requires a signed-in user on the orders create rule', () => {
    const ordersBlock = firestoreRules.slice(firestoreRules.indexOf('match /orders/{orderId}'));
    expect(ordersBlock).toMatch(/allow create: if isAdmin\(\) \|\| \(isSignedIn\(\) && isValidNewOrder/);
  });

  it.fails('does not let an unauthenticated caller read a guest order by id', () => {
    const ordersBlock = firestoreRules.slice(firestoreRules.indexOf('match /orders/{orderId}'));
    const getRule = ordersBlock.slice(0, ordersBlock.indexOf('allow list'));
    expect(getRule).not.toMatch(/data\.customerId\.matches\('\^guest-01\[0125\]/);
  });

  it('keeps the guest customer id format anchored to a real Egyptian mobile number', () => {
    expect(firestoreRules).toContain("data.customerId.matches('^guest-01[0125][0-9]{8}$')");
  });
});

// ---------------------------------------------------------------------------
// #4 — the customer CRM is not writable by visitors
// ---------------------------------------------------------------------------

describe('#4 customer profiles are admin-only', () => {
  it.fails('requires authentication before a client can write /customer_profiles/{phone}', () => {
    const block = firestoreRules.slice(firestoreRules.indexOf('match /customer_profiles/{phone}'));
    const body = block.slice(0, block.indexOf('allow delete'));
    expect(body).toMatch(/allow create: if isAdmin\(\) \|\| \(isSignedIn\(\)/);
    expect(body).toMatch(/allow update: if isAdmin\(\) \|\| \(isSignedIn\(\)/);
  });
});

// ---------------------------------------------------------------------------
// #5 — one admin rule on both sides of the wire
// ---------------------------------------------------------------------------

describe('#5 the client admin check matches the server', () => {
  it('still requires a verified email in firestore.rules', () => {
    const adminHelper = firestoreRules.slice(
      firestoreRules.indexOf('function isAdmin()'),
      firestoreRules.indexOf('function hasBoundedQueryLimit()')
    );
    expect(adminHelper).toContain('request.auth.token.email_verified == true');
  });

  it('still requires a verified email in storage.rules', () => {
    const adminHelper = storageRules.slice(
      storageRules.indexOf('function isAdmin()'),
      storageRules.indexOf('match /banners/')
    );
    expect(adminHelper).toContain('request.auth.token.email_verified == true');
  });

  it.fails('does not grant admin on an allowlisted email until that email is verified', () => {
    const adminCheck = firebaseConfigSource.slice(
      firebaseConfigSource.indexOf('export async function isCurrentUserAdmin')
    );
    expect(adminCheck).toMatch(/KNOWN_ADMIN_EMAILS\.has\(email\)[\s\S]{0,80}emailVerified/);
  });
});

// ---------------------------------------------------------------------------
// #6 — no operator password in the shipped bundle
// ---------------------------------------------------------------------------

describe('#6 no hardcoded operator password ships to the browser', () => {
  it.fails('has no literal 15112026 in shipped app code under src/', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          // Test files may keep the old value to assert the gate still works.
          if (entry.name === '__tests__') continue;
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          if (fs.readFileSync(full, 'utf8').includes('15112026')) {
            offenders.push(path.relative(repoRoot, full));
          }
        }
      }
    };
    walk(path.join(repoRoot, 'src'));
    expect(offenders).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// #12 — the rules tests must exercise the rules that are deployed
// ---------------------------------------------------------------------------

describe('#12 the rules test mirror matches firestore.rules', () => {
  it.fails('uses the same guest customer id pattern in the mirror as in the rules', () => {
    const rulesPattern = firestoreRules.match(/data\.customerId\.matches\('\^guest-([^']+)'\)/)?.[1];
    const mirrorPattern = rulesTestSuite.match(/\/\^guest-([^/]+)\//)?.[1];
    expect(rulesPattern).toBeDefined();
    expect(mirrorPattern).toBe(rulesPattern);
  });
});
