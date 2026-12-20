import crypto from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS, maskPhoneNumber } from '../shared/index.js';

export type SecurityEventType =
  | 'AUTH_FAILURE'
  | 'RATE_LIMIT_EXCEEDED'
  | 'CSRF_ORIGIN_BLOCKED'
  | 'FORBIDDEN_ACCESS'
  | 'PIN_BRUTE_FORCE_BLOCKED'
  | 'ADMIN_WALLET_ACTION'
  | 'VALIDATION_FAILURE'
  | 'FRAUD_PREVENTION_TRIGGERED'
  | 'APP_CHECK_FAILURE';

export type AuditActionType =
  | 'ORDER_CREATED'
  | 'ORDER_STATUS_CHANGED'
  | 'ORDER_DELIVERY_VERIFIED'
  | 'WALLET_WELCOME_BONUS'
  | 'WALLET_CASHBACK_AWARDED'
  | 'WALLET_TOPUP'
  | 'ROLE_CLAIM_UPDATED'
  | 'DOCUMENT_DELETED'
  | 'ORDER_REVIEW_CREATED';

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorRole: 'customer' | 'admin' | 'system';
  action: AuditActionType;
  targetId: string;
  ip: string;
  requestId: string;
  metadata?: Record<string, string | number | boolean | null>;
  timestamp: string;
}

export function generateRequestId(): string {
  return crypto.randomUUID();
}

function scrubSensitiveMeta(
  meta: Record<string, string | number | boolean | undefined | null>
): Record<string, string | number | boolean | null> {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined) continue;
    const lowerKey = k.toLowerCase();
    if (
      lowerKey.includes('secret') ||
      lowerKey.includes('token') ||
      lowerKey.includes('password') ||
      lowerKey === 'pin'
    ) {
      clean[k] = '[REDACTED]';
    } else if (lowerKey.includes('phone') && typeof v === 'string') {
      clean[k] = maskPhoneNumber(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export function logStructured(
  level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY_AUDIT',
  eventType: string,
  meta: Record<string, string | number | boolean | undefined | null>
): void {
  const payload = JSON.stringify({
    level,
    timestamp: new Date().toISOString(),
    eventType,
    ...scrubSensitiveMeta(meta),
  });
  if (level === 'ERROR') {
    console.error(payload);
  } else if (level === 'WARN' || level === 'SECURITY_AUDIT') {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}

export async function writeAuditLog(
  adminDb: Firestore,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): Promise<void> {
  const id = `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const timestamp = new Date().toISOString();
  const safeMeta = entry.metadata ? scrubSensitiveMeta(entry.metadata) : undefined;
  const docData: AuditLogEntry = {
    id,
    actorUid: entry.actorUid,
    actorRole: entry.actorRole,
    action: entry.action,
    targetId: entry.targetId,
    ip: entry.ip,
    requestId: entry.requestId,
    ...(safeMeta ? { metadata: safeMeta } : {}),
    timestamp,
  };

  logStructured('INFO', `AUDIT_${entry.action}`, {
    requestId: entry.requestId,
    actorUid: entry.actorUid,
    actorRole: entry.actorRole,
    targetId: entry.targetId,
    ip: entry.ip,
  });

  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return;
  }

  try {
    await adminDb.collection(COLLECTIONS.AUDIT_LOGS).doc(id).set(docData);
  } catch (err) {
    logStructured('ERROR', 'AUDIT_LOG_WRITE_FAILED', {
      requestId: entry.requestId,
      reason: err instanceof Error ? err.message.slice(0, 100) : 'unknown',
    });
  }
}
