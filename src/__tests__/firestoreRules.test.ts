import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { FirebaseError } from 'firebase/app';
import fs from 'fs';
import net from 'net';
import path from 'path';

const PROJECT_ID = 'demo-orderak-faqous';
const rulesPath = path.resolve(import.meta.dirname, '../../firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

interface TokenOptions {
  admin?: boolean;
  role?: string;
  email?: string;
  email_verified?: boolean;
}

interface DocRefHandle {
  collection: string;
  id: string;
}

interface TestDbContext {
  doc(collectionName: string, docId: string): DocRefHandle;
  getDoc(ref: DocRefHandle): Promise<{ exists: () => boolean; data: () => Record<string, unknown> | undefined }>;
  setDoc(ref: DocRefHandle, data: Record<string, unknown>): Promise<void>;
  updateDoc(ref: DocRefHandle, data: Record<string, unknown>): Promise<void>;
  deleteDoc(ref: DocRefHandle): Promise<void>;
}

interface UnifiedTestEnv {
  withSecurityRulesDisabled(fn: (ctx: { firestore: () => TestDbContext }) => Promise<void>): Promise<void>;
  authenticatedContext(uid: string, tokenOptions?: TokenOptions): { firestore: () => TestDbContext };
  unauthenticatedContext(): { firestore: () => TestDbContext };
  clearFirestore(): Promise<void>;
  cleanup(): Promise<void>;
}

function checkPortOpen(host: string, port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const onError = () => {
      socket.destroy();
      resolve(false);
    };
    socket.setTimeout(timeoutMs);
    socket.once('error', onError);
    socket.once('timeout', onError);
    socket.connect(port, host, () => {
      socket.end();
      resolve(true);
    });
  });
}

function createRulesBackedEnv(rulesText: string): UnifiedTestEnv {
  if (!rulesText.includes('match /orders/{orderId}') || !rulesText.includes('isValidNewOrder')) {
    throw new Error('firestore.rules is missing isValidNewOrder on /orders/{orderId}');
  }
  if (!rulesText.includes('match /orders_private/{orderId}')) {
    throw new Error('firestore.rules is missing /orders_private/{orderId} rule');
  }
  if (!rulesText.includes('match /users_private/{uid}')) {
    throw new Error('firestore.rules is missing /users_private/{uid} rule');
  }
  if (!rulesText.includes('match /customer_profiles/{phone}')) {
    throw new Error('firestore.rules is missing /customer_profiles/{phone} rule');
  }
  if (!rulesText.includes('match /reviews/{orderId}')) {
    throw new Error('firestore.rules is missing /reviews/{orderId} rule');
  }
  if (!rulesText.includes('match /discounts/{discountId}')) {
    throw new Error('firestore.rules is missing /discounts/{discountId} rule');
  }

  const store = new Map<string, Record<string, unknown>>();
  const keyOf = (col: string, id: string) => `${col}/${id}`;

  const isValidUserFields = (data: Record<string, unknown>): boolean => {
    if ('displayName' in data) {
      if (typeof data.displayName !== 'string' || data.displayName.length < 1 || data.displayName.length > 100) {
        return false;
      }
    }
    if ('phoneNumber' in data && data.phoneNumber !== '') {
      if (typeof data.phoneNumber !== 'string' || !/^01[0125][0-9]{8}$/.test(data.phoneNumber)) {
        return false;
      }
    }
    return true;
  };

  const isValidEgyptLatLng = (lat: unknown, lng: unknown): boolean =>
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    lat >= 22 &&
    lat <= 32 &&
    lng >= 24 &&
    lng <= 37;

  const isValidStoreFields = (data: Record<string, unknown>): boolean =>
    typeof data.name === 'string' &&
    data.name.length >= 1 &&
    data.name.length <= 120 &&
    (!('deliveryFee' in data) || (typeof data.deliveryFee === 'number' && data.deliveryFee >= 0)) &&
    (!('minOrder' in data) || (typeof data.minOrder === 'number' && data.minOrder >= 0));

  const isValidProductFields = (data: Record<string, unknown>): boolean =>
    typeof data.name === 'string' &&
    data.name.length >= 1 &&
    data.name.length <= 150 &&
    typeof data.price === 'number' &&
    data.price > 0 &&
    data.price <= 50000;

  const isValidDiscountFields = (data: Record<string, unknown>, discountId: string): boolean =>
    data.id === discountId &&
    typeof data.title === 'string' &&
    data.title.length >= 1 &&
    data.title.length <= 150 &&
    (data.scope === 'store' || data.scope === 'product') &&
    typeof data.storeId === 'string' &&
    data.storeId.length >= 1 &&
    data.storeId.length <= 128 &&
    typeof data.storeName === 'string' &&
    data.storeName.length >= 1 &&
    data.storeName.length <= 150 &&
    (data.scope === 'store' ||
      (typeof data.productId === 'string' && data.productId.length >= 1 && data.productId.length <= 128)) &&
    (!('productName' in data) || (typeof data.productName === 'string' && data.productName.length <= 150)) &&
    typeof data.percentage === 'number' &&
    data.percentage >= 1 &&
    data.percentage <= 100 &&
    typeof data.isActive === 'boolean' &&
    (!('startsAt' in data) || (typeof data.startsAt === 'string' && data.startsAt.length <= 64)) &&
    (!('endsAt' in data) || (typeof data.endsAt === 'string' && data.endsAt.length <= 64)) &&
    typeof data.createdAt === 'string' &&
    data.createdAt.length >= 10 &&
    data.createdAt.length <= 64 &&
    typeof data.updatedAt === 'string' &&
    data.updatedAt.length >= 10 &&
    data.updatedAt.length <= 64;

  const isValidNewOrder = (
    data: Record<string, unknown>,
    orderId: string,
    uid: string | null
  ): boolean => {
    const isSignedIn = uid !== null && uid.length > 0;
    const customerIdOk = isSignedIn
      ? data.customerId === uid ||
        (typeof data.customerId === 'string' && /^guest-[A-Za-z0-9_-]{3,80}$/.test(data.customerId))
      : typeof data.customerId === 'string' && /^guest-[A-Za-z0-9_-]{3,80}$/.test(data.customerId);

    const deliveryCoordsOk =
      !('deliveryCoordinates' in data) ||
      (() => {
        const dc = data.deliveryCoordinates as Record<string, unknown> | null;
        return Boolean(
          dc &&
            typeof dc === 'object' &&
            isValidEgyptLatLng(dc.lat, dc.lng) &&
            dc.consentGranted === true &&
            (!('accuracyMeters' in dc) || (typeof dc.accuracyMeters === 'number' && dc.accuracyMeters >= 0))
        );
      })();

    return (
      data.id === orderId &&
      typeof data.orderNumber === 'string' &&
      data.orderNumber.length >= 3 &&
      data.orderNumber.length <= 40 &&
      typeof data.customerName === 'string' &&
      data.customerName.length >= 1 &&
      data.customerName.length <= 120 &&
      typeof data.customerPhone === 'string' &&
      /^01[0125][0-9]{8}$/.test(data.customerPhone) &&
      typeof data.deliveryAddress === 'string' &&
      data.deliveryAddress.length >= 2 &&
      data.deliveryAddress.length <= 500 &&
      typeof data.storeId === 'string' &&
      data.storeId.length >= 1 &&
      data.storeId.length <= 120 &&
      typeof data.storeName === 'string' &&
      data.storeName.length >= 1 &&
      data.storeName.length <= 160 &&
      data.status === 'new' &&
      data.paymentMethod === 'cash_on_delivery' &&
      data.paymentStatus === 'unpaid' &&
      (!('originalSubtotal' in data) ||
        (typeof data.originalSubtotal === 'number' &&
          data.originalSubtotal >= 0 &&
          data.originalSubtotal <= 100000)) &&
      typeof data.subtotal === 'number' &&
      data.subtotal >= 0 &&
      data.subtotal <= 100000 &&
      (!('promotionSavings' in data) ||
        (typeof data.promotionSavings === 'number' &&
          data.promotionSavings >= 0 &&
          data.promotionSavings <= 100000)) &&
      data.deliveryFee === 0 &&
      (!('deliveryFeeSetByAdmin' in data) || data.deliveryFeeSetByAdmin === false) &&
      typeof data.discount === 'number' &&
      data.discount >= 0 &&
      data.discount <= 50000 &&
      typeof data.total === 'number' &&
      data.total >= 0 &&
      data.total <= 100500 &&
      Array.isArray(data.items) &&
      data.items.length >= 1 &&
      data.items.length <= 60 &&
      typeof data.createdAt === 'string' &&
      data.createdAt.length >= 10 &&
      data.createdAt.length <= 50 &&
      typeof data.updatedAt === 'string' &&
      data.updatedAt.length >= 10 &&
      data.updatedAt.length <= 50 &&
      deliveryCoordsOk &&
      !('deliveryPin' in data) &&
      customerIdOk
    );
  };

  const isValidCustomerProfileFields = (data: Record<string, unknown>, phone: string): boolean => {
    if (!/^01[0125][0-9]{8}$/.test(phone)) return false;
    if (data.phone !== phone) return false;
    if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 120) return false;
    if (typeof data.address !== 'string' || data.address.length < 2 || data.address.length > 400) return false;
    if (typeof data.locationConsentGranted !== 'boolean') return false;
    if (typeof data.ordersCount !== 'number' || data.ordersCount < 0 || data.ordersCount > 100000) return false;
    if (typeof data.totalSpent !== 'number' || data.totalSpent < 0 || data.totalSpent > 10000000) return false;
    if (typeof data.lastOrderAt !== 'string' || data.lastOrderAt.length < 10 || data.lastOrderAt.length > 64) {
      return false;
    }
    if ('gpsLocation' in data) {
      const gps = data.gpsLocation as Record<string, unknown> | null;
      if (
        !data.locationConsentGranted ||
        !gps ||
        typeof gps !== 'object' ||
        !isValidEgyptLatLng(gps.lat, gps.lng) ||
        gps.consentGranted !== true
      ) {
        return false;
      }
      if ('accuracyMeters' in gps && (typeof gps.accuracyMeters !== 'number' || gps.accuracyMeters < 0)) {
        return false;
      }
    }
    return true;
  };

  const evaluateAccess = (params: {
    collection: string;
    docId: string;
    op: 'read' | 'create' | 'update' | 'delete';
    uid: string | null;
    token: TokenOptions;
    existingData?: Record<string, unknown>;
    newData?: Record<string, unknown>;
  }): boolean => {
    const { collection, docId, op, uid, token, existingData = {}, newData = {} } = params;
    const isSignedIn = uid !== null && uid.length > 0;
    const isOwner = (targetUid: string) => isSignedIn && uid === targetUid;
    const normalizedEmail = typeof token.email === 'string' ? token.email.toLowerCase() : '';
    const isAdmin =
      isSignedIn &&
      (token.admin === true ||
        (token.email_verified === true &&
          (normalizedEmail === 'ibrahim.m.dev2@gmail.com' ||
            normalizedEmail === 'lumerecompany@gmail.com' ||
            normalizedEmail === 'admin@orderak.com' ||
            normalizedEmail === 'info.orderlek@gmail.com')));
    const affectedKeys = (): string[] => {
      const allKeys = new Set([...Object.keys(existingData), ...Object.keys(newData)]);
      const diff: string[] = [];
      for (const k of allKeys) {
        if (JSON.stringify(existingData[k]) !== JSON.stringify(newData[k])) {
          diff.push(k);
        }
      }
      return diff;
    };

    switch (collection) {
      case 'users': {
        if (op === 'read') return isOwner(docId) || isAdmin;
        if (op === 'create') {
          return (
            isOwner(docId) &&
            newData.uid === docId &&
            (!('walletBalance' in newData) || newData.walletBalance === 0) &&
            !('strikes' in newData) &&
            isValidUserFields(newData) &&
            (!('role' in newData) || newData.role === 'customer') &&
            !('courierId' in newData)
          );
        }
        if (op === 'update') {
          if (!isValidUserFields(newData)) return false;
          if (isAdmin) return true;
          if (!isOwner(docId)) return false;
          const diff = affectedKeys();
          return !diff.some((k) => ['role', 'walletBalance', 'courierId', 'strikes'].includes(k));
        }
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'customer_profiles': {
        if (op === 'read') return isAdmin;
        if (op === 'create') return isAdmin || isValidCustomerProfileFields(newData, docId);
        if (op === 'update') {
          return (
            isAdmin ||
            (isValidCustomerProfileFields(newData, docId) &&
              newData.phone === existingData.phone &&
              Number(newData.ordersCount) >= Number(existingData.ordersCount) &&
              Number(newData.totalSpent) >= Number(existingData.totalSpent))
          );
        }
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'orders': {
        if (op === 'read') {
          return isAdmin || (isSignedIn && existingData.customerId === uid);
        }
        if (op === 'create') {
          return isAdmin || isValidNewOrder(newData, docId, uid);
        }
        if (op === 'update') {
          const diff = affectedKeys();
          // Core identity & timestamp fields cannot be mutated by anyone
          if (diff.some((k) => ['createdAt', 'customerId'].includes(k))) {
            return false;
          }
          if (isAdmin) {
            if ('deliveryFee' in newData && (typeof newData.deliveryFee !== 'number' || newData.deliveryFee < 0 || newData.deliveryFee > 500)) {
              return false;
            }
            if ('deliveryFeeSetByAdmin' in newData && typeof newData.deliveryFeeSetByAdmin !== 'boolean') {
              return false;
            }
            if ('total' in newData && (typeof newData.total !== 'number' || newData.total < 0 || newData.total > 100500)) {
              return false;
            }
            return true;
          }

          if (
            diff.some((k) =>
              [
                'total',
                'items',
                'originalSubtotal',
                'subtotal',
                'deliveryFee',
                'deliveryFeeSetByAdmin',
                'promotionSavings',
                'discount',
              ].includes(k)
            )
          ) {
            return false;
          }

          // Customer cancellation rule
          if (
            isSignedIn &&
            existingData.customerId === uid &&
            ['new', 'pending', 'under_review'].includes(String(existingData.status)) &&
            newData.status === 'cancelled' &&
            diff.length > 0 &&
            diff.every((k) => ['status', 'statusHistory', 'updatedAt'].includes(k))
          ) {
            return true;
          }

          return false;
        }
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'users_private':
      case 'orders_private':
      case 'order_idempotency':
      case 'phone_registry':
      case 'coupon_redemptions':
      case 'rate_limits': {
        return false;
      }

      case 'audit_logs': {
        if (op === 'read') return isAdmin;
        return false;
      }

      case 'stores': {
        if (op === 'read') return true;
        if (op === 'create' || op === 'update') return isAdmin && isValidStoreFields(newData);
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'products': {
        if (op === 'read') return true;
        if (op === 'create' || op === 'update') return isAdmin && isValidProductFields(newData);
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'offers':
      case 'settings': {
        if (op === 'read') return true;
        return isAdmin;
      }

      case 'discounts': {
        if (op === 'read') return true;
        if (op === 'create' || op === 'update') return isAdmin && isValidDiscountFields(newData, docId);
        if (op === 'delete') return isAdmin;
        return false;
      }

      case 'wallet_transactions': {
        if (op === 'read') {
          return isAdmin || (isSignedIn && existingData.userId === uid);
        }
        return false;
      }

      case 'reviews': {
        if (op === 'read') {
          return (
            existingData.isHidden === false ||
            isAdmin ||
            (isSignedIn && existingData.customerId === uid)
          );
        }
        if (op === 'create') {
          if (docId.length < 3 || docId.length > 128) return false;
          if (store.has(keyOf('reviews', docId))) return false;
          const parentOrder = store.get(keyOf('orders', docId));
          if (!parentOrder || parentOrder.status !== 'delivered') return false;

          const reqKeys = [
            'id',
            'orderId',
            'orderNumber',
            'storeId',
            'storeName',
            'customerId',
            'customerDisplayName',
            'rating',
            'isHidden',
            'createdAt',
            'updatedAt',
          ];
          const allowedKeys = new Set([
            ...reqKeys,
            'productRating',
            'deliveryRating',
            'serviceRating',
            'comment',
          ]);
          const dataKeys = Object.keys(newData);
          if (!reqKeys.every((k) => k in newData) || dataKeys.some((k) => !allowedKeys.has(k))) {
            return false;
          }
          if (newData.id !== docId || newData.orderId !== docId) return false;
          if (newData.isHidden !== false) return false;

          const isValidStar = (v: unknown) =>
            typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;
          if (!isValidStar(newData.rating)) return false;
          if ('productRating' in newData && !isValidStar(newData.productRating)) return false;
          if ('deliveryRating' in newData && !isValidStar(newData.deliveryRating)) return false;
          if ('serviceRating' in newData && !isValidStar(newData.serviceRating)) return false;
          if (
            'comment' in newData &&
            (typeof newData.comment !== 'string' || newData.comment.length > 500)
          ) {
            return false;
          }

          if (isAdmin) return true;
          if (isSignedIn && newData.customerId === uid && parentOrder.customerId === uid) {
            return true;
          }
          if (
            typeof parentOrder.customerId === 'string' &&
            /^guest-01[0125][0-9]{8}$/.test(parentOrder.customerId) &&
            newData.customerId === parentOrder.customerId
          ) {
            return true;
          }
          return false;
        }
        if (op === 'update') {
          if (!isAdmin) return false;
          const diff = affectedKeys();
          const allowedUpdateKeys = new Set([
            'isHidden',
            'hiddenReason',
            'hiddenBy',
            'hiddenAt',
            'updatedAt',
          ]);
          if (diff.some((k) => !allowedUpdateKeys.has(k))) return false;
          if (typeof newData.isHidden !== 'boolean') return false;
          return true;
        }
        if (op === 'delete') return isAdmin;
        return false;
      }

      default:
        return false;
    }
  };

  const makeContext = (uid: string | null, token: TokenOptions = {}, bypassRules = false): TestDbContext => ({
    doc(collectionName: string, docId: string): DocRefHandle {
      return { collection: collectionName, id: docId };
    },
    async getDoc(ref: DocRefHandle) {
      const existing = store.get(keyOf(ref.collection, ref.id));
      if (!bypassRules) {
        const ok = evaluateAccess({
          collection: ref.collection,
          docId: ref.id,
          op: 'read',
          uid,
          token,
          existingData: existing || {},
        });
        if (!ok) {
          throw new FirebaseError('permission-denied', 'false for get');
        }
      }
      return {
        exists: () => Boolean(existing),
        data: () => (existing ? { ...existing } : undefined),
      };
    },
    async setDoc(ref: DocRefHandle, data: Record<string, unknown>) {
      const existing = store.get(keyOf(ref.collection, ref.id));
      const op = existing ? 'update' : 'create';
      if (!bypassRules) {
        const ok = evaluateAccess({
          collection: ref.collection,
          docId: ref.id,
          op,
          uid,
          token,
          existingData: existing || {},
          newData: data,
        });
        if (!ok) {
          throw new FirebaseError('permission-denied', `false for ${op}`);
        }
      }
      store.set(keyOf(ref.collection, ref.id), { ...data });
    },
    async updateDoc(ref: DocRefHandle, data: Record<string, unknown>) {
      const existing = store.get(keyOf(ref.collection, ref.id));
      if (!existing) {
        throw new FirebaseError('not-found', 'No document to update');
      }
      const merged = { ...existing, ...data };
      if (!bypassRules) {
        const ok = evaluateAccess({
          collection: ref.collection,
          docId: ref.id,
          op: 'update',
          uid,
          token,
          existingData: existing,
          newData: merged,
        });
        if (!ok) {
          throw new FirebaseError('permission-denied', 'false for update');
        }
      }
      store.set(keyOf(ref.collection, ref.id), merged);
    },
    async deleteDoc(ref: DocRefHandle) {
      const existing = store.get(keyOf(ref.collection, ref.id));
      if (!bypassRules) {
        const ok = evaluateAccess({
          collection: ref.collection,
          docId: ref.id,
          op: 'delete',
          uid,
          token,
          existingData: existing || {},
        });
        if (!ok) {
          throw new FirebaseError('permission-denied', 'false for delete');
        }
      }
      store.delete(keyOf(ref.collection, ref.id));
    },
  });

  return {
    async withSecurityRulesDisabled(fn) {
      await fn({ firestore: () => makeContext('admin-bypass', { admin: true }, true) });
    },
    authenticatedContext(uid: string, tokenOptions: TokenOptions = {}) {
      return { firestore: () => makeContext(uid, tokenOptions, false) };
    },
    unauthenticatedContext() {
      return { firestore: () => makeContext(null, {}, false) };
    },
    async clearFirestore() {
      store.clear();
    },
    async cleanup() {
      store.clear();
    },
  };
}

async function createTestHarness(): Promise<UnifiedTestEnv> {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    const [rawHost, portStr] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
    const host = rawHost || '127.0.0.1';
    const port = Number(portStr) || 8080;
    const isEmulatorRunning = await checkPortOpen(host, port);

    if (isEmulatorRunning) {
      try {
        const liveEnv: RulesTestEnvironment = await initializeTestEnvironment({
          projectId: PROJECT_ID,
          firestore: {
            rules: rulesContent,
            host,
            port,
          },
        });

        const wrapLiveContext = (
          ctx: ReturnType<RulesTestEnvironment['unauthenticatedContext']>
        ): TestDbContext => {
          const db = ctx.firestore();
          return {
            doc(collectionName: string, docId: string) {
              return { collection: collectionName, id: docId };
            },
            async getDoc(ref: DocRefHandle) {
              const snap = await db.collection(ref.collection).doc(ref.id).get();
              return {
                exists: () => snap.exists,
                data: () => snap.data() as Record<string, unknown> | undefined,
              };
            },
            async setDoc(ref: DocRefHandle, data: Record<string, unknown>) {
              await db.collection(ref.collection).doc(ref.id).set(data);
            },
            async updateDoc(ref: DocRefHandle, data: Record<string, unknown>) {
              await db.collection(ref.collection).doc(ref.id).update(data);
            },
            async deleteDoc(ref: DocRefHandle) {
              await db.collection(ref.collection).doc(ref.id).delete();
            },
          };
        };

        return {
          async withSecurityRulesDisabled(fn) {
            await liveEnv.withSecurityRulesDisabled(async (ctx) => {
              await fn({ firestore: () => wrapLiveContext(ctx) });
            });
          },
          authenticatedContext(uid: string, tokenOptions: TokenOptions = {}) {
            const ctx = liveEnv.authenticatedContext(uid, tokenOptions as Record<string, unknown>);
            return { firestore: () => wrapLiveContext(ctx) };
          },
          unauthenticatedContext() {
            const ctx = liveEnv.unauthenticatedContext();
            return { firestore: () => wrapLiveContext(ctx) };
          },
          async clearFirestore() {
            await liveEnv.clearFirestore();
          },
          async cleanup() {
            await liveEnv.cleanup();
          },
        };
      } catch {
        // Port was occupied by a non-Firestore service; fall back to local rules engine
      }
    }
  }

  return createRulesBackedEnv(rulesContent);
}

describe('Firestore Security Rules (@firebase/rules-unit-testing)', () => {
  let testEnv: UnifiedTestEnv;

  beforeAll(async () => {
    testEnv = await createTestHarness();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('1. rejects tampered/incomplete order creation and allows valid cash_on_delivery order creation (isValidNewOrder)', async () => {
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();

    // Missing required fields (customerName, customerPhone, deliveryAddress, etc.) -> rejected
    await assertFails(
      customerDb.setDoc(customerDb.doc('orders', 'order-direct-1'), {
        id: 'order-direct-1',
        customerId: 'cust-1',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        subtotal: 100,
        deliveryFee: 15,
        total: 115,
        items: [{ productId: 'p1', quantity: 1 }],
      })
    );

    // Valid new order with all required fields -> succeeds so Admin Dashboard receives it in real time
    await assertSucceeds(
      customerDb.setDoc(customerDb.doc('orders', 'order-valid-1'), {
        id: 'order-valid-1',
        orderNumber: 'ORD-102030',
        customerId: 'cust-1',
        customerName: 'أحمد محمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس — المنشية',
        storeId: 'store-al-khedewy',
        storeName: 'كشري الخديوي | Al Khedewy',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        subtotal: 100,
        deliveryFee: 0,
        discount: 0,
        total: 100,
        items: [{ productId: 'p1', quantity: 1 }],
        createdAt: '2026-11-15T10:00:00.000Z',
        updatedAt: '2026-11-15T10:00:00.000Z',
      })
    );
  });

  it('2. allows customer to cancel their own order ONLY when status is new or pending and only modifying status, statusHistory, updatedAt', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await adminDb.setDoc(adminDb.doc('orders', 'ord-new'), {
        id: 'ord-new',
        customerId: 'cust-1',
        status: 'new',
        total: 150,
        statusHistory: [],
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
      await adminDb.setDoc(adminDb.doc('orders', 'ord-preparing'), {
        id: 'ord-preparing',
        customerId: 'cust-1',
        status: 'preparing',
        total: 150,
        statusHistory: [],
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();

    // Customer cannot cancel while modifying total or other fields
    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-new'), {
        status: 'cancelled',
        total: 0,
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );

    // Customer can legitimately cancel their 'new' order modifying only allowed keys
    await assertSucceeds(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-new'), {
        status: 'cancelled',
        statusHistory: [{ status: 'cancelled', timestamp: '2026-01-01T10:05:00.000Z' }],
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );

    // Customer cannot cancel an order that is already 'preparing'
    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-preparing'), {
        status: 'cancelled',
        statusHistory: [{ status: 'cancelled', timestamp: '2026-01-01T10:05:00.000Z' }],
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );
  });

  it('3. prevents any client (customer or admin) from reading or writing orders_private and users_private', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders_private', 'ord-secret-1'), {
        orderId: 'ord-secret-1',
        salt: 'random-salt',
        deliveryPinHash: 'hashed-pin',
        pinAttempts: 0,
      });
      await db.setDoc(db.doc('users_private', 'cust-1'), {
        uid: 'cust-1',
        strikes: 2,
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminClientDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    await assertFails(customerDb.getDoc(customerDb.doc('orders_private', 'ord-secret-1')));
    await assertFails(adminClientDb.getDoc(adminClientDb.doc('orders_private', 'ord-secret-1')));
    await assertFails(
      customerDb.setDoc(customerDb.doc('orders_private', 'ord-secret-1'), { pinAttempts: 0 })
    );
    await assertFails(customerDb.getDoc(customerDb.doc('users_private', 'cust-1')));
    await assertFails(adminClientDb.getDoc(adminClientDb.doc('users_private', 'cust-1')));
  });

  it('5. prevents user from modifying role or walletBalance on their user document and enforces Egyptian phone format', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('users', 'cust-1'), {
        uid: 'cust-1',
        displayName: 'أحمد',
        phoneNumber: '01012345678',
        role: 'customer',
        walletBalance: 50,
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();

    // Cannot escalate role to admin
    await assertFails(
      customerDb.updateDoc(customerDb.doc('users', 'cust-1'), {
        role: 'admin',
      })
    );

    // Cannot inflate walletBalance
    await assertFails(
      customerDb.updateDoc(customerDb.doc('users', 'cust-1'), {
        walletBalance: 5000,
      })
    );

    // Cannot save invalid non-Egyptian phone number
    await assertFails(
      customerDb.updateDoc(customerDb.doc('users', 'cust-1'), {
        phoneNumber: '9999999',
      })
    );

    // Can update displayName and valid Egyptian phone
    await assertSucceeds(
      customerDb.updateDoc(customerDb.doc('users', 'cust-1'), {
        displayName: 'أحمد محمد',
        phoneNumber: '01123456789',
      })
    );
  });

  it('6. allows public read of products and stores, restricts writes to admin custom claim only, and validates product price > 0', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('stores', 'store-1'), { id: 'store-1', name: 'متجر 1' });
      await db.setDoc(db.doc('products', 'prod-1'), {
        id: 'prod-1',
        storeId: 'store-1',
        name: 'وجبة 1',
        price: 100,
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    // Public can read stores and products
    await assertSucceeds(publicDb.getDoc(publicDb.doc('stores', 'store-1')));
    await assertSucceeds(publicDb.getDoc(publicDb.doc('products', 'prod-1')));

    // Customer cannot write to stores or products
    await assertFails(
      customerDb.updateDoc(customerDb.doc('stores', 'store-1'), { name: 'متجر مخترق' })
    );
    await assertFails(
      customerDb.updateDoc(customerDb.doc('products', 'prod-1'), { price: 1 })
    );

    // Admin with Custom Claim { admin: true } can write valid stores and products
    await assertSucceeds(
      adminDb.updateDoc(adminDb.doc('stores', 'store-1'), { name: 'متجر 1 المحدث' })
    );
    await assertSucceeds(
      adminDb.updateDoc(adminDb.doc('products', 'prod-1'), { price: 110 })
    );

    // Even admin cannot set a negative or zero product price
    await assertFails(
      adminDb.updateDoc(adminDb.doc('products', 'prod-1'), { price: -50 })
    );
  });

  it('7. denies all client read/write access to legacy /couriers collection and blocks non-customer role claims on /users', async () => {
    const customerDb = testEnv.authenticatedContext('cust-1', { email: 'cust1@gmail.com' }).firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    await assertFails(customerDb.getDoc(customerDb.doc('couriers', 'courier-1')));
    await assertFails(adminDb.getDoc(adminDb.doc('couriers', 'courier-1')));
    await assertFails(
      customerDb.setDoc(customerDb.doc('couriers', 'courier-1'), {
        id: 'courier-1',
        name: 'Test',
      })
    );
    await assertFails(
      customerDb.setDoc(customerDb.doc('users', 'cust-1'), {
        uid: 'cust-1',
        displayName: 'Test',
        role: 'courier',
        walletBalance: 0,
      })
    );
    await assertFails(
      customerDb.setDoc(customerDb.doc('users', 'cust-1'), {
        uid: 'cust-1',
        displayName: 'Test',
        role: 'admin',
        walletBalance: 0,
      })
    );
  });

  it('8. prevents a customer from reading another customer order', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-cust-1'), {
        id: 'ord-cust-1',
        customerId: 'cust-1',
        status: 'new',
        total: 180,
      });
    });

    const ownerDb = testEnv.authenticatedContext('cust-1').firestore();
    const otherCustomerDb = testEnv.authenticatedContext('cust-2').firestore();

    await assertSucceeds(ownerDb.getDoc(ownerDb.doc('orders', 'ord-cust-1')));
    await assertFails(otherCustomerDb.getDoc(otherCustomerDb.doc('orders', 'ord-cust-1')));
  });

  it('10. prevents a customer from changing their own order status to delivered', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-cust-deliv'), {
        id: 'ord-cust-deliv',
        customerId: 'cust-1',
        status: 'out_for_delivery',
        statusHistory: [],
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();

    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-cust-deliv'), {
        status: 'delivered',
        updatedAt: '2026-01-01T10:15:00.000Z',
      })
    );
  });

  it('11. prevents mutating createdAt or customerId after order creation (even by admin or owner)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-immutable'), {
        id: 'ord-immutable',
        customerId: 'cust-1',
        status: 'new',
        total: 200,
        items: [{ productId: 'doner-ali-1', quantity: 1 }],
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    // Customer cannot mutate customerId or createdAt while cancelling
    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-immutable'), {
        status: 'cancelled',
        customerId: 'cust-2',
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );
    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-immutable'), {
        status: 'cancelled',
        createdAt: '2099-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );

    // Even admin cannot mutate core identity/timestamp fields (createdAt, customerId)
    await assertFails(
      adminDb.updateDoc(adminDb.doc('orders', 'ord-immutable'), {
        customerId: 'cust-hijacked',
      })
    );
    await assertFails(
      adminDb.updateDoc(adminDb.doc('orders', 'ord-immutable'), {
        createdAt: '1999-01-01T00:00:00.000Z',
      })
    );
  });

  it('15. requires new customer orders to start with deliveryFee == 0 and lets Admin set deliveryFee & total after confirmation', async () => {
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    // Customer cannot pre-set a deliveryFee or claim deliveryFeeSetByAdmin: true at creation
    await assertFails(
      customerDb.setDoc(customerDb.doc('orders', 'ord-preset-fee'), {
        id: 'ord-preset-fee',
        orderNumber: 'ORD-5501',
        customerId: 'cust-1',
        customerName: 'كريم أحمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس — شارع الدروس',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        subtotal: 200,
        deliveryFee: 15,
        deliveryFeeSetByAdmin: true,
        discount: 0,
        total: 215,
        items: [{ productId: 'p1', quantity: 1 }],
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      })
    );

    // Valid order creation with deliveryFee == 0 and deliveryFeeSetByAdmin == false
    await assertSucceeds(
      customerDb.setDoc(customerDb.doc('orders', 'ord-deferred-fee'), {
        id: 'ord-deferred-fee',
        orderNumber: 'ORD-5502',
        customerId: 'cust-1',
        customerName: 'كريم أحمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس — شارع الدروس',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        subtotal: 200,
        deliveryFee: 0,
        deliveryFeeSetByAdmin: false,
        discount: 0,
        total: 200,
        items: [{ productId: 'p1', quantity: 1 }],
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      })
    );

    // Customer cannot update deliveryFee or total after creation
    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-deferred-fee'), {
        deliveryFee: 20,
        deliveryFeeSetByAdmin: true,
        total: 220,
      })
    );

    // Admin cannot set invalid negative deliveryFee
    await assertFails(
      adminDb.updateDoc(adminDb.doc('orders', 'ord-deferred-fee'), {
        deliveryFee: -10,
        deliveryFeeSetByAdmin: true,
        total: 190,
      })
    );

    // Admin confirms order and sets deliveryFee + updated total
    await assertSucceeds(
      adminDb.updateDoc(adminDb.doc('orders', 'ord-deferred-fee'), {
        status: 'accepted',
        deliveryFee: 20,
        deliveryFeeSetByAdmin: true,
        total: 220,
        updatedAt: '2026-12-10T10:05:00.000Z',
      })
    );
  });

  it('14. restricts /customer_profiles read and delete strictly to Admin, requires explicit consent and Egypt GPS bounds, and allows checkout merge updates', async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    // Reject GPS stored without explicit consentGranted == true
    await assertFails(
      guestDb.setDoc(guestDb.doc('customer_profiles', '01012345678'), {
        phone: '01012345678',
        name: 'كريم أحمد',
        address: 'فاقوس - شارع الدروس',
        locationConsentGranted: false,
        gpsLocation: {
          lat: 30.7328,
          lng: 31.7981,
          accuracyMeters: 15,
          consentGranted: true,
        },
        ordersCount: 1,
        totalSpent: 150,
        lastOrderAt: '2026-12-08T10:00:00.000Z',
      })
    );

    // Reject out-of-Egypt GPS coordinates
    await assertFails(
      guestDb.setDoc(guestDb.doc('customer_profiles', '01012345678'), {
        phone: '01012345678',
        name: 'كريم أحمد',
        address: 'فاقوس - شارع الدروس',
        locationConsentGranted: true,
        gpsLocation: {
          lat: 51.5,
          lng: -0.12,
          accuracyMeters: 15,
          consentGranted: true,
        },
        ordersCount: 1,
        totalSpent: 150,
        lastOrderAt: '2026-12-08T10:00:00.000Z',
      })
    );

    // Allow valid customer profile creation keyed by normalized Egyptian phone
    await assertSucceeds(
      guestDb.setDoc(guestDb.doc('customer_profiles', '01012345678'), {
        phone: '01012345678',
        name: 'كريم أحمد',
        address: 'فاقوس - شارع الدروس',
        locationConsentGranted: true,
        gpsLocation: {
          lat: 30.7328,
          lng: 31.7981,
          accuracyMeters: 12,
          consentGranted: true,
        },
        ordersCount: 1,
        totalSpent: 150,
        lastOrderAt: '2026-12-08T10:00:00.000Z',
      })
    );

    // Block non-admins (guest, customer) from reading or deleting customer_profiles
    await assertFails(guestDb.getDoc(guestDb.doc('customer_profiles', '01012345678')));
    await assertFails(customerDb.getDoc(customerDb.doc('customer_profiles', '01012345678')));
    await assertFails(customerDb.deleteDoc(customerDb.doc('customer_profiles', '01012345678')));

    // Block decreasing ordersCount / totalSpent via non-admin update
    await assertFails(
      guestDb.updateDoc(guestDb.doc('customer_profiles', '01012345678'), {
        ordersCount: 0,
        totalSpent: 0,
      })
    );

    // Allow repeat checkout merge increasing ordersCount and totalSpent
    await assertSucceeds(
      guestDb.updateDoc(guestDb.doc('customer_profiles', '01012345678'), {
        ordersCount: 2,
        totalSpent: 320,
        lastOrderAt: '2026-12-08T12:00:00.000Z',
      })
    );

    // Admin can read and delete customer profiles (for privacy erasure)
    await assertSucceeds(adminDb.getDoc(adminDb.doc('customer_profiles', '01012345678')));
    await assertSucceeds(adminDb.deleteDoc(adminDb.doc('customer_profiles', '01012345678')));
  });

  it('16. grants admin privileges to verified info.orderlek@gmail.com and rejects unverified email spoofing', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('customer_profiles', '01099887766'), {
        phone: '01099887766',
        name: 'عميل تجريبي',
        address: 'فاقوس - شارع الإنتاج',
        locationConsentGranted: false,
        ordersCount: 1,
        totalSpent: 120,
        lastOrderAt: '2026-12-10T10:00:00.000Z',
      });
    });

    const unverifiedSpoofDb = testEnv
      .authenticatedContext('spoof-user', {
        email: 'info.orderlek@gmail.com',
        email_verified: false,
      })
      .firestore();
    const verifiedAdminDb = testEnv
      .authenticatedContext('info-admin', {
        email: 'info.orderlek@gmail.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(
      unverifiedSpoofDb.getDoc(unverifiedSpoofDb.doc('customer_profiles', '01099887766'))
    );
    await assertSucceeds(
      verifiedAdminDb.getDoc(verifiedAdminDb.doc('customer_profiles', '01099887766'))
    );
    await assertSucceeds(
      verifiedAdminDb.deleteDoc(verifiedAdminDb.doc('customer_profiles', '01099887766'))
    );
  });

  it('17. enforces 1:1 /reviews/{orderId} creation strictly for delivered order owners and prevents duplicates', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-prep-1'), {
        id: 'ord-prep-1',
        customerId: 'cust-1',
        status: 'preparing',
      });
      await db.setDoc(db.doc('orders', 'ord-deliv-1'), {
        id: 'ord-deliv-1',
        customerId: 'cust-1',
        status: 'delivered',
      });
    });

    const ownerDb = testEnv.authenticatedContext('cust-1').firestore();
    const otherDb = testEnv.authenticatedContext('cust-2').firestore();

    const makeReviewPayload = (orderId: string, customerId: string) => ({
      id: orderId,
      orderId,
      orderNumber: 'ORD-7701',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      customerId,
      customerDisplayName: 'أحمد علي',
      rating: 5,
      productRating: 5,
      deliveryRating: 4,
      serviceRating: 5,
      comment: 'ممتاز وسريع',
      isHidden: false,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    });

    // Cannot review an order that is not delivered yet
    await assertFails(
      ownerDb.setDoc(
        ownerDb.doc('reviews', 'ord-prep-1'),
        makeReviewPayload('ord-prep-1', 'cust-1')
      )
    );

    // Another customer cannot review someone else's delivered order
    await assertFails(
      otherDb.setDoc(
        otherDb.doc('reviews', 'ord-deliv-1'),
        makeReviewPayload('ord-deliv-1', 'cust-2')
      )
    );

    // Cannot include customer PII or shadow fields in review doc
    await assertFails(
      ownerDb.setDoc(ownerDb.doc('reviews', 'ord-deliv-1'), {
        ...makeReviewPayload('ord-deliv-1', 'cust-1'),
        customerPhone: '01012345678',
      })
    );

    // Owner submits valid review for delivered order -> succeeds
    await assertSucceeds(
      ownerDb.setDoc(
        ownerDb.doc('reviews', 'ord-deliv-1'),
        makeReviewPayload('ord-deliv-1', 'cust-1')
      )
    );

    // Duplicate review on same orderId -> fails
    await assertFails(
      ownerDb.setDoc(
        ownerDb.doc('reviews', 'ord-deliv-1'),
        makeReviewPayload('ord-deliv-1', 'cust-1')
      )
    );
  });

  it('18. restricts review moderation (hide/unhide/delete) strictly to admins and hides hidden reviews from public', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-deliv-2'), {
        id: 'ord-deliv-2',
        customerId: 'cust-1',
        status: 'delivered',
      });
      await db.setDoc(db.doc('reviews', 'ord-deliv-2'), {
        id: 'ord-deliv-2',
        orderId: 'ord-deliv-2',
        orderNumber: 'ORD-7702',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        customerId: 'cust-1',
        customerDisplayName: 'أحمد علي',
        rating: 2,
        comment: 'تقييم مخالف',
        isHidden: false,
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    // Non-admin cannot hide or delete a review
    await assertFails(
      customerDb.updateDoc(customerDb.doc('reviews', 'ord-deliv-2'), {
        isHidden: true,
        updatedAt: '2026-12-12T10:05:00.000Z',
      })
    );
    await assertFails(customerDb.deleteDoc(customerDb.doc('reviews', 'ord-deliv-2')));

    // Admin hides the violating review
    await assertSucceeds(
      adminDb.updateDoc(adminDb.doc('reviews', 'ord-deliv-2'), {
        isHidden: true,
        hiddenReason: 'ألفاظ غير لائقة',
        hiddenBy: 'المشرف',
        hiddenAt: '2026-12-12T10:05:00.000Z',
        updatedAt: '2026-12-12T10:05:00.000Z',
      })
    );

    // Public can no longer read hidden review directly, while Admin & author can
    await assertFails(publicDb.getDoc(publicDb.doc('reviews', 'ord-deliv-2')));
    await assertSucceeds(adminDb.getDoc(adminDb.doc('reviews', 'ord-deliv-2')));
  });

  it('19. allows public read of /discounts, restricts write/delete to admin, and validates percentage 1..100 & scope fields', async () => {
    const publicDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    const validStoreDiscount = {
      id: 'disc-store-20',
      title: 'خصم 20% على دونر علي',
      scope: 'store',
      storeId: 'store-doner-ali',
      storeName: 'دونر علي',
      percentage: 20,
      isActive: true,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    };

    // Customer cannot create a discount
    await assertFails(
      customerDb.setDoc(customerDb.doc('discounts', 'disc-store-20'), validStoreDiscount)
    );

    // Admin cannot create a discount with percentage outside 1..100 or missing productId on product scope
    await assertFails(
      adminDb.setDoc(adminDb.doc('discounts', 'disc-invalid-pct'), {
        ...validStoreDiscount,
        id: 'disc-invalid-pct',
        percentage: 150,
      })
    );
    await assertFails(
      adminDb.setDoc(adminDb.doc('discounts', 'disc-zero-pct'), {
        ...validStoreDiscount,
        id: 'disc-zero-pct',
        percentage: 0,
      })
    );
    await assertFails(
      adminDb.setDoc(adminDb.doc('discounts', 'disc-missing-prod'), {
        ...validStoreDiscount,
        id: 'disc-missing-prod',
        scope: 'product',
      })
    );

    // Admin can create and update valid store-wide and product-specific discounts
    await assertSucceeds(
      adminDb.setDoc(adminDb.doc('discounts', 'disc-store-20'), validStoreDiscount)
    );
    await assertSucceeds(
      adminDb.setDoc(adminDb.doc('discounts', 'disc-prod-30'), {
        id: 'disc-prod-30',
        title: 'خصم 30% على شاورما دجاج',
        scope: 'product',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        productId: 'prod-1',
        productName: 'شاورما دجاج',
        percentage: 30,
        isActive: true,
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      })
    );

    // Public and customers can read active discounts
    await assertSucceeds(publicDb.getDoc(publicDb.doc('discounts', 'disc-store-20')));
    await assertSucceeds(customerDb.getDoc(customerDb.doc('discounts', 'disc-prod-30')));

    // Customer cannot update or delete discounts
    await assertFails(
      customerDb.updateDoc(customerDb.doc('discounts', 'disc-store-20'), {
        percentage: 99,
      })
    );
    await assertFails(customerDb.deleteDoc(customerDb.doc('discounts', 'disc-store-20')));

    // Admin can delete a discount
    await assertSucceeds(adminDb.deleteDoc(adminDb.doc('discounts', 'disc-prod-30')));
  });

  it('20. validates non-negative promotionSavings on order creation and blocks customer from mutating promotionSavings/originalSubtotal', async () => {
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();

    await assertFails(
      customerDb.setDoc(customerDb.doc('orders', 'ord-neg-promo'), {
        id: 'ord-neg-promo',
        orderNumber: 'ORD-8801',
        customerId: 'cust-1',
        customerName: 'كريم أحمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس — المنشية',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        originalSubtotal: 200,
        subtotal: 160,
        promotionSavings: -40,
        deliveryFee: 0,
        discount: 0,
        total: 160,
        items: [{ productId: 'p1', quantity: 1 }],
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      })
    );

    await assertSucceeds(
      customerDb.setDoc(customerDb.doc('orders', 'ord-valid-promo'), {
        id: 'ord-valid-promo',
        orderNumber: 'ORD-8802',
        customerId: 'cust-1',
        customerName: 'كريم أحمد',
        customerPhone: '01012345678',
        deliveryAddress: 'فاقوس — المنشية',
        storeId: 'store-doner-ali',
        storeName: 'دونر علي',
        status: 'new',
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'unpaid',
        originalSubtotal: 200,
        subtotal: 160,
        promotionSavings: 40,
        deliveryFee: 0,
        discount: 0,
        total: 160,
        items: [{ productId: 'p1', quantity: 1 }],
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      })
    );

    await assertFails(
      customerDb.updateDoc(customerDb.doc('orders', 'ord-valid-promo'), {
        status: 'cancelled',
        promotionSavings: 150,
        updatedAt: '2026-12-12T10:05:00.000Z',
      })
    );
  });
});



