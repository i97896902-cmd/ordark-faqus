import type { IncomingMessage, ServerResponse } from 'http';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getAppCheck } from 'firebase-admin/app-check';
import crypto from 'crypto';
import { COLLECTIONS } from '../shared/index.js';
import {
  logStructured,
  SecurityEventType,
  generateRequestId,
  writeAuditLog,
} from './_logger.js';

export { generateRequestId, writeAuditLog, logStructured };

export function hasServiceAccountCredentials(): boolean {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
}

export function getAdminServices() {
  const defaultProjectId = process.env.VITE_FIREBASE_PROJECT_ID || 'ordark-e6c1c';
  if (getApps().length === 0) {
    const rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (rawKey) {
      try {
        const parsed = JSON.parse(rawKey);
        initializeApp({
          credential: cert(parsed),
          projectId: parsed.project_id || defaultProjectId,
        });
      } catch {
        initializeApp({ projectId: defaultProjectId });
      }
    } else {
      initializeApp({ projectId: defaultProjectId });
    }
  }
  const databaseId =
    process.env.VITE_FIREBASE_DATABASE_ID ||
    'ai-studio-order-3e69c9bc-5f16-48ae-aa69-471f3b599015';
  const primaryApp = getApps()[0];
  const adminDb =
    databaseId && databaseId !== '(default)' && primaryApp
      ? getFirestore(primaryApp, databaseId)
      : getFirestore();
  const adminAuth = getAuth();
  const adminAppCheck = getAppCheck();
  return { adminDb, adminAuth, adminAppCheck };
}

export function logSecurityEvent(
  eventType: SecurityEventType,
  meta: Record<string, string | number | boolean | undefined | null>
): void {
  logStructured('SECURITY_AUDIT', eventType, meta);
}

export function getClientIp(req: IncomingMessage): string {
  const xff = req.headers?.['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : xff || req.socket?.remoteAddress || 'unknown';
  const firstSegment = String(raw).split(',')[0] || 'unknown';
  return firstSegment.trim().slice(0, 64);
}

export function getRequestId(req: IncomingMessage, res?: ServerResponse): string {
  const existing = req.headers?.['x-request-id'];
  const reqId =
    typeof existing === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(existing.trim())
      ? existing.trim()
      : generateRequestId();
  if (res && typeof res.setHeader === 'function') {
    res.setHeader('X-Request-Id', reqId);
  }
  return reqId;
}

function getAllowedOriginsSet(): Set<string> {
  const raw = process.env.ALLOWED_ORIGINS || '';
  const list = [
    'https://ordark-faqus.vercel.app',
    'ordark-faqus.vercel.app',
    ...raw.split(','),
  ]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(list);
}

// Enforce strict CORS & CSRF Origin verification on state-changing requests
export function verifyOriginAndCors(
  req: IncomingMessage,
  res: ServerResponse
): boolean {
  const origin = req.headers?.origin;
  const host = req.headers?.host || '';

  if (typeof res.setHeader === 'function') {
    res.setHeader('Vary', 'Origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
  }

  if (!origin) {
    const secFetchSite = req.headers?.['sec-fetch-site'];
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      logSecurityEvent('CSRF_ORIGIN_BLOCKED', {
        ip: getClientIp(req),
        secFetchSite: String(secFetchSite),
      });
      return false;
    }
    return true;
  }

  try {
    const parsed = new URL(origin);
    const normalizedOrigin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
    const originHost = parsed.host.toLowerCase();
    const expectedHost = host.toLowerCase();
    const isSameHost = Boolean(expectedHost) && originHost === expectedHost;

    const allowedOrigins = getAllowedOriginsSet();
    const isExplicitlyAllowed =
      allowedOrigins.has(normalizedOrigin) || allowedOrigins.has(originHost);

    const isDevLocalhost =
      process.env.NODE_ENV !== 'production' &&
      (originHost.startsWith('localhost:') ||
        originHost === 'localhost' ||
        originHost.startsWith('127.0.0.1:'));

    if (isSameHost || isExplicitlyAllowed || isDevLocalhost) {
      if (typeof res.setHeader === 'function') {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Firebase-AppCheck, Idempotency-Key, X-Request-Id'
        );
      }
      return true;
    }
  } catch {
    // Malformed origin
  }

  logSecurityEvent('CSRF_ORIGIN_BLOCKED', {
    ip: getClientIp(req),
    origin: String(origin).slice(0, 120),
  });
  return false;
}

/**
 * Verifies Firebase App Check token via adminAppCheck.verifyToken when present or enforced.
 */
export async function verifyAppCheckToken(
  req: IncomingMessage,
  clientIp = 'unknown',
  requestId = ''
): Promise<boolean> {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return true;
  }

  const rawToken = req.headers?.['x-firebase-appcheck'];
  const token = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const enforceStrict = process.env.ENFORCE_APP_CHECK === 'true';

  if (!token || typeof token !== 'string' || !token.trim()) {
    if (enforceStrict) {
      logSecurityEvent('APP_CHECK_FAILURE', {
        ip: clientIp,
        requestId,
        reason: 'missing_app_check_token',
      });
      return false;
    }
    return true;
  }

  try {
    const { adminAppCheck } = getAdminServices();
    await adminAppCheck.verifyToken(token.trim());
    return true;
  } catch {
    logSecurityEvent('APP_CHECK_FAILURE', {
      ip: clientIp,
      requestId,
      reason: 'invalid_app_check_token',
    });
    return !enforceStrict;
  }
}

// Fallback in-memory buckets used only when Firestore is unreachable in local unit tests
const fallbackRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimitMemory(
  key: string,
  maxPerWindow = 20,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const entry = fallbackRateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    fallbackRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxPerWindow) {
    logSecurityEvent('RATE_LIMIT_EXCEEDED', { bucketKey: key });
    return false;
  }
  entry.count += 1;
  return true;
}

/**
 * Distributed rate limiter backed by Firestore (rate_limits/{bucketHash})
 * with atomic transaction updates across serverless instances.
 */
export async function checkRateLimit(
  key: string,
  maxPerWindow = 20,
  windowMs = 60_000
): Promise<boolean> {
  if (
    process.env.VITEST === 'true' ||
    process.env.NODE_ENV === 'test' ||
    !hasServiceAccountCredentials()
  ) {
    return checkRateLimitMemory(key, maxPerWindow, windowMs);
  }

  try {
    const { adminDb } = getAdminServices();
    const bucketId = crypto.createHash('sha256').update(key).digest('hex').slice(0, 40);
    const ref = adminDb.collection(COLLECTIONS.RATE_LIMITS).doc(bucketId);
    const now = Date.now();

    const allowed = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!snap.exists || !data || typeof data.resetAt !== 'number' || now > data.resetAt) {
        tx.set(ref, {
          count: 1,
          resetAt: now + windowMs,
          updatedAt: new Date(now).toISOString(),
        });
        return true;
      }
      const currentCount = Number(data.count) || 0;
      if (currentCount >= maxPerWindow) {
        return false;
      }
      tx.update(ref, {
        count: currentCount + 1,
        updatedAt: new Date(now).toISOString(),
      });
      return true;
    });

    if (!allowed) {
      logSecurityEvent('RATE_LIMIT_EXCEEDED', { bucketKey: key });
    }
    return allowed;
  } catch {
    return checkRateLimitMemory(key, maxPerWindow, windowMs);
  }
}

export async function verifyBearerToken(
  authHeader?: string,
  clientIp = 'unknown',
  requestId = ''
): Promise<DecodedIdToken> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logSecurityEvent('AUTH_FAILURE', { ip: clientIp, requestId, reason: 'missing_bearer' });
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    logSecurityEvent('AUTH_FAILURE', { ip: clientIp, requestId, reason: 'malformed_token' });
    throw new Error('UNAUTHORIZED');
  }
  try {
    const { adminAuth } = getAdminServices();
    return await adminAuth.verifyIdToken(token, hasServiceAccountCredentials());
  } catch {
    logSecurityEvent('AUTH_FAILURE', {
      ip: clientIp,
      requestId,
      reason: 'invalid_or_revoked_token',
    });
    throw new Error('UNAUTHORIZED');
  }
}

const VERIFIED_ADMIN_EMAILS = new Set([
  'ibrahim.m.dev2@gmail.com',
  'lumerecompany@gmail.com',
  'admin@orderak.com',
  'info.orderlek@gmail.com',
]);

/**
 * Requires either `admin === true` custom claim OR an allowlisted admin email, along with a verified email (or second-factor MFA when configured).
 */
export function isVerifiedAdmin(decoded: DecodedIdToken): boolean {
  const email = typeof decoded.email === 'string' ? decoded.email.toLowerCase().trim() : '';
  const hasAdminPrivilege = decoded.admin === true || (email.length > 0 && VERIFIED_ADMIN_EMAILS.has(email));
  if (!hasAdminPrivilege) return false;
  if (process.env.REQUIRE_ADMIN_MFA === 'true' && !decoded.firebase?.sign_in_second_factor) {
    return false;
  }
  return decoded.email_verified === true || Boolean(decoded.firebase?.sign_in_second_factor);
}

export function generatePinSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

function getPinHmacSecret(): string {
  const secret = process.env.PIN_HMAC_SECRET;
  if (secret && secret.trim().length >= 16) {
    return secret.trim();
  }
  const saKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (saKey && saKey.trim().length >= 32) {
    return crypto.createHash('sha256').update(`orderak-pin-pepper:${saKey.trim()}`).digest('hex');
  }
  if (process.env.NODE_ENV === 'production') {
    logStructured('WARN', 'MISSING_PIN_HMAC_SECRET', { env: 'production' });
  }
  return 'orderak-faqous-dev-pin-hmac-secret-key';
}

export function hashDeliveryPin(pin: string, salt = ''): string {
  const secret = getPinHmacSecret();
  const normalizedPin = String(pin).trim();
  const normalizedSalt = `${String(salt).trim()}:${secret}`;
  return crypto
    .scryptSync(normalizedPin, normalizedSalt, 32, { N: 16384, r: 8, p: 1 })
    .toString('hex');
}

export function verifyDeliveryPinHash(
  submittedPin: string,
  salt: string,
  expectedHashHex: string
): boolean {
  if (!expectedHashHex || typeof expectedHashHex !== 'string') {
    return false;
  }
  const computedHex = hashDeliveryPin(submittedPin, salt);
  const a = Buffer.from(computedHex, 'utf8');
  const b = Buffer.from(expectedHashHex, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function generateSecurePin(): string {
  return String(crypto.randomInt(1000, 10000));
}
