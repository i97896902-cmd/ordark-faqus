import { auth, getAppCheckTokenString } from '../firebase/config';
import { AR_MESSAGES } from '../i18n/ar';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly requestId?: string;

  constructor(message: string, status: number, code?: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export interface ApiRequestOptions<TBody = unknown> {
  method?: 'GET' | 'POST';
  body?: TBody;
  idempotencyKey?: string;
  timeoutMs?: number;
  requireAuth?: boolean;
}

export function generateClientIdempotencyKey(prefix = 'idem'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

/**
 * Unified API client (8.3.2) that automatically attaches:
 * - Authorization: Bearer <idToken>
 * - X-Firebase-AppCheck: <appCheckToken> (when configured)
 * - Idempotency-Key (when provided)
 * - X-Request-Id for end-to-end correlation
 */
export async function apiRequest<TResponse = Record<string, unknown>, TBody = unknown>(
  path: string,
  options: ApiRequestOptions<TBody> = {}
): Promise<TResponse> {
  const {
    method = 'POST',
    body,
    idempotencyKey,
    timeoutMs = 15000,
    requireAuth = true,
  } = options;

  const currentUser = auth.currentUser;
  if (requireAuth && !currentUser) {
    throw new ApiError(AR_MESSAGES.auth.loginRequired, 401, 'AUTH_REQUIRED');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-Id': generateClientIdempotencyKey('req'),
  };

  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  if (currentUser) {
    const idToken = await currentUser.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  const appCheckToken = await getAppCheckTokenString();
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutHandle =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      ...(method === 'POST' && body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch (err) {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      isAbort ? AR_MESSAGES.network.timeout : AR_MESSAGES.orders.networkError,
      0,
      isAbort ? 'TIMEOUT' : 'NETWORK_ERROR'
    );
  }

  if (timeoutHandle) clearTimeout(timeoutHandle);

  const payload = (await response.json().catch(() => null)) as
    | (Record<string, unknown> & { error?: string; code?: string; requestId?: string })
    | null;

  if (!response.ok) {
    const serverMessage =
      (payload && typeof payload.error === 'string' && payload.error) ||
      AR_MESSAGES.orders.createFailed;
    throw new ApiError(
      serverMessage,
      response.status,
      payload?.code,
      payload?.requestId
    );
  }

  return (payload || {}) as TResponse;
}
