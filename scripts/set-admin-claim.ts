import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { writeAuditLog, generateRequestId } from '../api/_logger';

/**
 * CLI Script to grant or revoke Admin / Courier Custom Claims on Firebase Auth users,
 * immediately revoke refresh tokens (forcing session refresh), and record an audit log.
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT_KEY='{"project_id":...}' npx tsx scripts/set-admin-claim.ts <email> [admin|courier|customer] [courierId]
 */
async function main() {
  const email = process.argv[2];
  const role = (process.argv[3] || 'admin') as 'admin' | 'courier' | 'customer';
  const courierId = process.argv[4];

  if (!email) {
    console.error(
      'Usage: npx tsx scripts/set-admin-claim.ts <email> [admin|courier|customer] [courierId]'
    );
    process.exit(1);
  }

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (getApps().length === 0) {
    if (rawServiceAccount) {
      initializeApp({
        credential: cert(JSON.parse(rawServiceAccount)),
      });
    } else {
      initializeApp();
    }
  }

  const adminAuth = getAuth();
  const adminDb = getFirestore();
  const user = await adminAuth.getUserByEmail(email.trim().toLowerCase());

  if (role === 'admin' && !user.emailVerified) {
    console.warn(
      `Warning: User ${user.email} does not have a verified email yet. Admin endpoints require email_verified === true.`
    );
  }

  const claims: Record<string, unknown> = {
    admin: role === 'admin',
    role,
    ...(courierId ? { courierId } : {}),
  };

  await adminAuth.setCustomUserClaims(user.uid, claims);
  // Revoke existing refresh tokens to invalidate old sessions upon role change (7.4.3)
  await adminAuth.revokeRefreshTokens(user.uid);

  await writeAuditLog(adminDb, {
    actorUid: 'cli-system-operator',
    actorRole: 'system',
    action: 'ROLE_CLAIM_UPDATED',
    targetId: user.uid,
    ip: '127.0.0.1',
    requestId: generateRequestId(),
    metadata: {
      newRole: role,
      isAdmin: role === 'admin',
      courierId: courierId || null,
    },
  });

  console.log(
    `Updated custom claims and revoked active refresh tokens for ${user.email} (${user.uid}):`,
    claims
  );
}

main().catch((err) => {
  console.error('Failed to set custom claim:', err);
  process.exit(1);
});
