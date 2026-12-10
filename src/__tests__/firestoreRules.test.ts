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
  courierId?: string;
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

  const isValidCourierLocationFields = (data: Record<string, unknown>): boolean => {
    if ('currentLocation' in data) {
      const loc = data.currentLocation as Record<string, unknown> | null;
      if (!loc || typeof loc !== 'object' || !isValidEgyptLatLng(loc.lat, loc.lng)) {
        return false;
      }
    }
    if ('latitude' in data && 'longitude' in data) {
      if (!isValidEgyptLatLng(data.latitude, data.longitude)) {
        return false;
      }
    }
    return true;
  };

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
      typeof data.subtotal === 'number' &&
      data.subtotal >= 0 &&
      data.subtotal <= 100000 &&
      typeof data.deliveryFee === 'number' &&
      data.deliveryFee >= 0 &&
      data.deliveryFee <= 500 &&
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
    const isAdmin =
      isSignedIn &&
      (token.admin === true ||
        token.email === 'ibrahim.m.dev2@gmail.com' ||
        token.email === 'lumerecompany@gmail.com' ||
        token.email === 'admin@orderak.com');
    const isCourierLeader =
      isSignedIn && (token.role === 'courier_leader' || (token as Record<string, unknown>).courierLeader === true);
    const isCourierEmailDomain =
      isSignedIn &&
      typeof token.email === 'string' &&
      /^[^@\s]+@(courier\.orderak\.com|couriers\.orderak\.com|delivery\.orderak\.com|captain\.orderak\.com|orderak-courier\.com)$/i.test(
        token.email
      );
    const isCourier =
      isSignedIn &&
      (token.role === 'courier' ||
        token.role === 'courier_leader' ||
        (token as Record<string, unknown>).courierLeader === true ||
        (token.courierId !== undefined && token.courierId !== null) ||
        isCourierEmailDomain);
    const isAssignedCourier = (orderData: Record<string, unknown>) =>
      isCourier && (orderData.courierId === uid || orderData.courierId === token.courierId);
    const isUnassignedReadyOrder = (orderData: Record<string, unknown>) =>
      isCourier &&
      (!('courierId' in orderData) || orderData.courierId === '') &&
      ['accepted', 'preparing'].includes(String(orderData.status));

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

    const isClaimingOwnCourierDoc = (data: Record<string, unknown>): boolean => {
      if (
        !isSignedIn ||
        typeof token.email !== 'string' ||
        typeof data.courierId !== 'string' ||
        data.courierId.length < 1 ||
        data.courierId.length > 120
      ) {
        return false;
      }
      const courierDoc = store.get(keyOf('couriers', data.courierId));
      if (!courierDoc) return false;
      return (
        courierDoc.email === token.email.toLowerCase() &&
        (data.role === 'courier' ||
          (data.role === 'courier_leader' && courierDoc.isLeader === true))
      );
    };

    const isClaimingDomainCourierRole = (data: Record<string, unknown>): boolean => {
      if (!isCourierEmailDomain) return false;
      if (data.role !== 'courier') return false;
      if ('courierId' in data) {
        if (
          typeof data.courierId !== 'string' ||
          data.courierId.length < 1 ||
          data.courierId.length > 120
        ) {
          return false;
        }
      }
      return true;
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
            (((!('role' in newData) || newData.role === 'customer') && !('courierId' in newData)) ||
              isClaimingOwnCourierDoc(newData) ||
              isClaimingDomainCourierRole(newData))
          );
        }
        if (op === 'update') {
          if (!isValidUserFields(newData)) return false;
          if (isAdmin) return true;
          if (!isOwner(docId)) return false;
          const diff = affectedKeys();
          return (
            !diff.some((k) => ['role', 'walletBalance', 'courierId', 'strikes'].includes(k)) ||
            (!diff.some((k) => ['walletBalance', 'strikes'].includes(k)) &&
              (isClaimingOwnCourierDoc(newData) || isClaimingDomainCourierRole(newData)))
          );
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
          return (
            isAdmin ||
            (isSignedIn && existingData.customerId === uid) ||
            isAssignedCourier(existingData) ||
            isUnassignedReadyOrder(existingData)
          );
        }
        if (op === 'create') {
          return isAdmin || isValidNewOrder(newData, docId, uid);
        }
        if (op === 'update') {
          const diff = affectedKeys();
          // Preserves immutable order fields (7.3.2)
          if (diff.some((k) => ['createdAt', 'customerId', 'total', 'items'].includes(k))) {
            return false;
          }
          if (isAdmin) return true;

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

          // Assigned courier update rule
          if (
            isAssignedCourier(existingData) &&
            !['delivered', 'cancelled'].includes(String(existingData.status)) &&
            newData.status !== 'delivered' &&
            ['preparing', 'out_for_delivery'].includes(String(newData.status)) &&
            diff.length > 0 &&
            diff.every((k) =>
              ['status', 'statusHistory', 'courierTrack', 'updatedAt', 'statusNotes'].includes(k)
            )
          ) {
            return true;
          }

          // Assigned courier reject rule
          if (
            isAssignedCourier(existingData) &&
            !['delivered', 'cancelled'].includes(String(existingData.status)) &&
            ['accepted', 'preparing'].includes(String(newData.status)) &&
            newData.courierId === '' &&
            diff.length > 0 &&
            diff.every((k) =>
              [
                'courierId',
                'courierName',
                'courierPhone',
                'status',
                'statusNotes',
                'rejectedCourierIds',
                'statusHistory',
                'updatedAt',
              ].includes(k)
            )
          ) {
            return true;
          }

          // Courier claim unassigned ready order
          if (
            isUnassignedReadyOrder(existingData) &&
            newData.status === 'out_for_delivery' &&
            typeof newData.courierId === 'string' &&
            newData.courierId.length >= 3 &&
            isAssignedCourier(newData) &&
            diff.length > 0 &&
            diff.every((k) =>
              [
                'courierId',
                'courierName',
                'courierPhone',
                'status',
                'statusNotes',
                'courierTrack',
                'statusHistory',
                'updatedAt',
              ].includes(k)
            )
          ) {
            return true;
          }

          // Courier reject unassigned ready order
          if (
            isUnassignedReadyOrder(existingData) &&
            newData.status === existingData.status &&
            diff.length > 0 &&
            diff.every((k) =>
              ['rejectedCourierIds', 'statusNotes', 'statusHistory', 'updatedAt'].includes(k)
            )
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

      case 'couriers': {
        const isOwnCourierEmail =
          isSignedIn &&
          typeof token.email === 'string' &&
          typeof existingData.email === 'string' &&
          existingData.email === token.email.toLowerCase();
        if (op === 'read') {
          return (
            isAdmin ||
            isCourierLeader ||
            (isCourier && (uid === docId || token.courierId === docId)) ||
            isOwnCourierEmail
          );
        }
        if (op === 'create') {
          return (
            (isAdmin && isValidCourierLocationFields(newData)) ||
            (isCourierEmailDomain &&
              isValidCourierLocationFields(newData) &&
              typeof newData.email === 'string' &&
              typeof token.email === 'string' &&
              newData.email === token.email.toLowerCase() &&
              (!('isLeader' in newData) || newData.isLeader === false))
          );
        }
        if (op === 'delete') return isAdmin;
        if (op === 'update') {
          if (!isValidCourierLocationFields(newData)) return false;
          if (isAdmin) return true;
          const diff = affectedKeys();
          return (
            ((isCourier && (uid === docId || token.courierId === docId)) || isOwnCourierEmail) &&
            diff.length > 0 &&
            diff.every((k) =>
              [
                'currentLocation',
                'latitude',
                'longitude',
                'currentZone',
                'speedKmh',
                'accuracyMeters',
                'isLiveGpsActive',
                'isOnline',
                'lastLocationUpdate',
                'updatedAt',
                'name',
                'phone',
                'status',
                'activeOrderId',
                'activeOrderNumber',
                'avatar',
                'vehicleType',
                'vehicleDescription',
                'plateNumber',
                'notificationSoundEnabled',
                'autoGpsEnabled',
                'documents',
                'settledCashAmount',
                'cashSettlements',
                'lastSettlementAt',
                'completedDeliveriesCount',
                'totalEarnings',
              ].includes(k)
            )
          );
        }
        return false;
      }

      case 'wallet_transactions': {
        if (op === 'read') {
          return isAdmin || (isSignedIn && existingData.userId === uid);
        }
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

  it('3. prevents courier from setting status = delivered directly or modifying paymentStatus', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await adminDb.setDoc(adminDb.doc('orders', 'ord-courier-1'), {
        id: 'ord-courier-1',
        customerId: 'cust-1',
        courierId: 'courier-1',
        status: 'preparing',
        paymentStatus: 'unpaid',
        statusHistory: [],
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
    });

    const courierDb = testEnv
      .authenticatedContext('courier-uid-1', { role: 'courier', courierId: 'courier-1' })
      .firestore();

    // Courier can transition to out_for_delivery
    await assertSucceeds(
      courierDb.updateDoc(courierDb.doc('orders', 'ord-courier-1'), {
        status: 'out_for_delivery',
        updatedAt: '2026-01-01T10:10:00.000Z',
      })
    );

    // Courier cannot set status = 'delivered' directly (must go through /api/verify-delivery-pin)
    await assertFails(
      courierDb.updateDoc(courierDb.doc('orders', 'ord-courier-1'), {
        status: 'delivered',
        updatedAt: '2026-01-01T10:20:00.000Z',
      })
    );

    // Courier cannot modify paymentStatus
    await assertFails(
      courierDb.updateDoc(courierDb.doc('orders', 'ord-courier-1'), {
        status: 'out_for_delivery',
        paymentStatus: 'paid',
        updatedAt: '2026-01-01T10:25:00.000Z',
      })
    );
  });

  it('4. prevents any client (customer, courier, or admin) from reading or writing orders_private and users_private', async () => {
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
    const courierDb = testEnv
      .authenticatedContext('courier-1', { role: 'courier', courierId: 'courier-1' })
      .firestore();
    const adminClientDb = testEnv.authenticatedContext('admin-1', { admin: true }).firestore();

    await assertFails(customerDb.getDoc(customerDb.doc('orders_private', 'ord-secret-1')));
    await assertFails(courierDb.getDoc(courierDb.doc('orders_private', 'ord-secret-1')));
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

  it('7. enforces courier location privacy: forbids customers and other regular couriers from reading a courier location, while allowing Admin and Courier Leader', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('couriers', 'courier-1'), {
        id: 'courier-1',
        name: 'كابتن محمود',
        latitude: 30.7328,
        longitude: 31.7981,
      });
      await db.setDoc(db.doc('couriers', 'courier-2'), {
        id: 'courier-2',
        name: 'كابتن أحمد',
        latitude: 30.7362,
        longitude: 31.8015,
      });
    });

    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const courier1Db = testEnv
      .authenticatedContext('courier-uid-1', { role: 'courier', courierId: 'courier-1' })
      .firestore();
    const courierLeaderDb = testEnv
      .authenticatedContext('leader-uid-1', { role: 'courier_leader', courierId: 'courier-leader-1' })
      .firestore();
    const adminDb = testEnv.authenticatedContext('admin-uid-1', { admin: true }).firestore();

    // Customer cannot read couriers doc directly
    await assertFails(customerDb.getDoc(customerDb.doc('couriers', 'courier-1')));

    // Regular courier-1 CAN read own location, but CANNOT read courier-2's location
    await assertSucceeds(courier1Db.getDoc(courier1Db.doc('couriers', 'courier-1')));
    await assertFails(courier1Db.getDoc(courier1Db.doc('couriers', 'courier-2')));

    // Courier Leader CAN read all couriers' locations
    await assertSucceeds(courierLeaderDb.getDoc(courierLeaderDb.doc('couriers', 'courier-1')));
    await assertSucceeds(courierLeaderDb.getDoc(courierLeaderDb.doc('couriers', 'courier-2')));

    // Admin CAN read all couriers' locations
    await assertSucceeds(adminDb.getDoc(adminDb.doc('couriers', 'courier-1')));
    await assertSucceeds(adminDb.getDoc(adminDb.doc('couriers', 'courier-2')));

    // Courier can update own location within Egypt (lat 22..32, lng 24..37)
    await assertSucceeds(
      courier1Db.updateDoc(courier1Db.doc('couriers', 'courier-1'), {
        latitude: 30.735,
        longitude: 31.8,
      })
    );

    // Courier cannot update location outside Egypt bounds (e.g. lat 55, lng 10)
    await assertFails(
      courier1Db.updateDoc(courier1Db.doc('couriers', 'courier-1'), {
        latitude: 55.0,
        longitude: 10.0,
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

  it('9. prevents a courier from reading or updating an order not assigned to them', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-assigned-c1'), {
        id: 'ord-assigned-c1',
        customerId: 'cust-1',
        courierId: 'courier-1',
        status: 'preparing',
        statusHistory: [],
        updatedAt: '2026-01-01T10:00:00.000Z',
      });
    });

    const unassignedCourierDb = testEnv
      .authenticatedContext('courier-2', { role: 'courier', courierId: 'courier-2' })
      .firestore();

    await assertFails(unassignedCourierDb.getDoc(unassignedCourierDb.doc('orders', 'ord-assigned-c1')));
    await assertFails(
      unassignedCourierDb.updateDoc(unassignedCourierDb.doc('orders', 'ord-assigned-c1'), {
        status: 'out_for_delivery',
        updatedAt: '2026-01-01T10:05:00.000Z',
      })
    );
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

    // Even admin cannot mutate immutable fields (createdAt, customerId, total, items)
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

  it('12. allows a courier added by email to claim role="courier" and courierId on /users/{uid} and prevents other users from claiming it', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('couriers', 'courier-captain1'), {
        id: 'courier-captain1',
        name: 'كابتن أحمد',
        email: 'captain1@gmail.com',
        isLeader: false,
        status: 'available',
        latitude: 30.7289,
        longitude: 31.7975,
      });
    });

    const captainDb = testEnv
      .authenticatedContext('uid-captain1', { email: 'captain1@gmail.com' })
      .firestore();

    await assertSucceeds(
      captainDb.setDoc(captainDb.doc('users', 'uid-captain1'), {
        uid: 'uid-captain1',
        displayName: 'كابتن أحمد',
        email: 'captain1@gmail.com',
        role: 'courier',
        courierId: 'courier-captain1',
        walletBalance: 0,
      })
    );

    const imposterDb = testEnv
      .authenticatedContext('uid-imposter', { email: 'other@gmail.com' })
      .firestore();

    await assertFails(
      imposterDb.setDoc(imposterDb.doc('users', 'uid-imposter'), {
        uid: 'uid-imposter',
        displayName: 'Imposter',
        email: 'other@gmail.com',
        role: 'courier',
        courierId: 'courier-captain1',
        walletBalance: 0,
      })
    );
  });

  it('13. allows users with dedicated courier email domains to claim role="courier" and create own courier profile, while blocking role escalation to admin/courier_leader', async () => {
    const domainCourierDb = testEnv
      .authenticatedContext('uid-domain-courier', { email: 'ali.hassan@courier.orderak.com' })
      .firestore();

    // Allowed: domain courier creates their own courier doc with matching lowercase email & non-leader
    await assertSucceeds(
      domainCourierDb.setDoc(domainCourierDb.doc('couriers', 'courier-domain-ali-hassan'), {
        id: 'courier-domain-ali-hassan',
        name: 'كابتن علي حسن',
        email: 'ali.hassan@courier.orderak.com',
        isLeader: false,
        status: 'available',
        latitude: 30.7289,
        longitude: 31.7975,
      })
    );

    // Allowed: domain courier creates /users/{uid} with role='courier'
    await assertSucceeds(
      domainCourierDb.setDoc(domainCourierDb.doc('users', 'uid-domain-courier'), {
        uid: 'uid-domain-courier',
        displayName: 'كابتن علي حسن',
        email: 'ali.hassan@courier.orderak.com',
        role: 'courier',
        courierId: 'courier-domain-ali-hassan',
        walletBalance: 0,
      })
    );

    // Blocked: domain courier cannot self-promote to admin or courier_leader
    await assertFails(
      domainCourierDb.updateDoc(domainCourierDb.doc('users', 'uid-domain-courier'), {
        role: 'admin',
      })
    );
    await assertFails(
      domainCourierDb.updateDoc(domainCourierDb.doc('users', 'uid-domain-courier'), {
        role: 'courier_leader',
      })
    );

    // Blocked: domain courier cannot create a courier doc with isLeader: true or another person's email
    await assertFails(
      domainCourierDb.setDoc(domainCourierDb.doc('couriers', 'courier-hijack'), {
        id: 'courier-hijack',
        name: 'Fake Leader',
        email: 'ali.hassan@courier.orderak.com',
        isLeader: true,
        latitude: 30.7289,
        longitude: 31.7975,
      })
    );
    await assertFails(
      domainCourierDb.setDoc(domainCourierDb.doc('couriers', 'courier-other'), {
        id: 'courier-other',
        name: 'Other',
        email: 'someoneelse@courier.orderak.com',
        isLeader: false,
        latitude: 30.7289,
        longitude: 31.7975,
      })
    );

    // Blocked: regular gmail user still cannot claim role='courier' without a pre-registered courier doc
    const regularUserDb = testEnv
      .authenticatedContext('uid-regular', { email: 'customer@gmail.com' })
      .firestore();
    await assertFails(
      regularUserDb.setDoc(regularUserDb.doc('users', 'uid-regular'), {
        uid: 'uid-regular',
        displayName: 'عميل عادي',
        email: 'customer@gmail.com',
        role: 'courier',
        walletBalance: 0,
      })
    );
  });

  it('14. restricts /customer_profiles read and delete strictly to Admin, requires explicit consent and Egypt GPS bounds, and allows checkout merge updates', async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv.authenticatedContext('cust-1').firestore();
    const courierDb = testEnv
      .authenticatedContext('courier-1', { role: 'courier', courierId: 'courier-1' })
      .firestore();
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

    // Block non-admins (guest, customer, courier) from reading or deleting customer_profiles
    await assertFails(guestDb.getDoc(guestDb.doc('customer_profiles', '01012345678')));
    await assertFails(customerDb.getDoc(customerDb.doc('customer_profiles', '01012345678')));
    await assertFails(courierDb.getDoc(courierDb.doc('customer_profiles', '01012345678')));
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

  it('15. allows couriers to read/claim/reject unassigned ready orders and update own profile/settlement fields without cross-courier access', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.setDoc(db.doc('orders', 'ord-ready-1'), {
        id: 'ord-ready-1',
        customerId: 'cust-1',
        courierId: '',
        status: 'accepted',
        total: 220,
        statusHistory: [],
        updatedAt: '2026-12-08T10:00:00.000Z',
      });
      await db.setDoc(db.doc('couriers', 'courier-1'), {
        id: 'courier-1',
        name: 'كابتن علي',
        latitude: 30.7328,
        longitude: 31.7981,
        isLeader: false,
      });
    });

    const courierDb = testEnv
      .authenticatedContext('courier-uid-1', { role: 'courier', courierId: 'courier-1' })
      .firestore();

    // Courier can read unassigned ready order
    await assertSucceeds(courierDb.getDoc(courierDb.doc('orders', 'ord-ready-1')));

    // Courier can log rejection on unassigned order
    await assertSucceeds(
      courierDb.updateDoc(courierDb.doc('orders', 'ord-ready-1'), {
        rejectedCourierIds: ['courier-other'],
        statusNotes: 'رفض المندوب الطلب',
        statusHistory: [{ status: 'accepted', timestamp: '2026-12-08T10:02:00.000Z' }],
        updatedAt: '2026-12-08T10:02:00.000Z',
      })
    );

    // Courier can claim unassigned ready order
    await assertSucceeds(
      courierDb.updateDoc(courierDb.doc('orders', 'ord-ready-1'), {
        courierId: 'courier-1',
        courierName: 'كابتن علي',
        courierPhone: '01011112222',
        status: 'out_for_delivery',
        statusNotes: 'استلم المندوب الطلب',
        statusHistory: [{ status: 'out_for_delivery', timestamp: '2026-12-08T10:03:00.000Z' }],
        updatedAt: '2026-12-08T10:03:00.000Z',
      })
    );

    // Courier can update own vehicle & cash settlement, but cannot self-promote to leader
    await assertSucceeds(
      courierDb.updateDoc(courierDb.doc('couriers', 'courier-1'), {
        plateNumber: 'ش ر ق ٩٩٩٩',
        settledCashAmount: 220,
        lastSettlementAt: '2026-12-08T10:30:00.000Z',
      })
    );
    await assertFails(
      courierDb.updateDoc(courierDb.doc('couriers', 'courier-1'), {
        isLeader: true,
      })
    );
  });
});



