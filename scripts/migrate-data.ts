import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import crypto from 'crypto';

/**
 * Data Migration Script:
 * Safely backfills statusHistory, deliveryPinHash, and schema fields on existing orders & users
 * without losing any existing customer or order records.
 */
function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(`orderak-pin:${pin.trim()}`).digest('hex');
}

async function migrate() {
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (getApps().length === 0) {
    if (rawServiceAccount) {
      initializeApp({ credential: cert(JSON.parse(rawServiceAccount)) });
    } else {
      initializeApp();
    }
  }

  const db = getFirestore();
  console.log('Starting non-destructive migration for users and orders...');

  // 1. Migrate Orders: ensure statusHistory exists & hash plaintext deliveryPin
  const ordersSnap = await db.collection('orders').limit(500).get();
  let migratedOrders = 0;

  for (const docSnap of ordersSnap.docs) {
    const data = docSnap.data();
    const updates: Record<string, unknown> = {};

    if (!Array.isArray(data.statusHistory) || data.statusHistory.length === 0) {
      updates.statusHistory = [
        {
          status: data.status || 'new',
          timestamp: data.createdAt || new Date().toISOString(),
          note: 'تم تسجيل الطلب',
          actor: 'customer',
        },
      ];
    }

    if (typeof data.deliveryPin === 'string' && !data.deliveryPinHash) {
      updates.deliveryPinHash = hashPin(data.deliveryPin);
    }

    if (Object.keys(updates).length > 0) {
      await docSnap.ref.set(updates, { merge: true });
      migratedOrders++;
    }
  }

  // 2. Migrate Users: ensure welcomeBonusGranted flag is set for existing users
  const usersSnap = await db.collection('users').limit(500).get();
  let migratedUsers = 0;

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    if (typeof data.walletBalance === 'number' && data.welcomeBonusGranted === undefined) {
      await userDoc.ref.set({ welcomeBonusGranted: true }, { merge: true });
      migratedUsers++;
    }
  }

  console.log(`Migration complete. Updated ${migratedOrders} orders and ${migratedUsers} users.`);
}

migrate().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
