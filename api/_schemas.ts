import { z } from 'zod';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  EGYPT_PHONE_REGEX,
  IDEMPOTENCY_KEY_REGEX,
  ORDER_LIMITS,
  sanitizeUserText,
} from '../shared/index.js';
import { SERVER_MESSAGES } from './_messages.js';

const sanitizedString = (minLen: number, maxLen: number) =>
  z
    .string()
    .transform((val) => sanitizeUserText(val, maxLen))
    .refine((val) => val.length >= minLen && val.length <= maxLen);

export const orderItemRequestSchema = z
  .object({
    productId: sanitizedString(1, 80),
    quantity: z.number().int().min(1).max(ORDER_LIMITS.MAX_QUANTITY_PER_ITEM),
  })
  .strict();

export const deliveryCoordinatesSchema = z
  .object({
    lat: z.number().finite().min(22).max(32),
    lng: z.number().finite().min(24).max(37),
    accuracyMeters: z.number().finite().min(0).max(50000).optional(),
    capturedAt: sanitizedString(10, 64).optional(),
    consentGranted: z.literal(true),
  })
  .strict();

export const createOrderBodySchema = z
  .object({
    storeId: sanitizedString(1, 80),
    items: z
      .array(orderItemRequestSchema)
      .min(1)
      .max(ORDER_LIMITS.MAX_ITEMS_PER_ORDER)
      .superRefine((items, ctx) => {
        const totalsByProduct = new Map<string, number>();
        for (const item of items) {
          const nextQty = (totalsByProduct.get(item.productId) || 0) + item.quantity;
          totalsByProduct.set(item.productId, nextQty);
          if (nextQty > ORDER_LIMITS.MAX_QUANTITY_PER_ITEM) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `إجمالي الكمية المطلوبة للصنف الواحد لا يمكن أن يتجاوز ${ORDER_LIMITS.MAX_QUANTITY_PER_ITEM}`,
            });
            break;
          }
        }
      }),
    couponCode: z
      .string()
      .transform((val) => sanitizeUserText(val, 32).toUpperCase())
      .optional(),
    deliveryAddress: sanitizedString(5, 300),
    deliveryCoordinates: deliveryCoordinatesSchema.optional(),
    customerName: sanitizedString(2, 100),
    customerPhone: z
      .string()
      .transform((val) => sanitizeUserText(val, 20))
      .refine((val) => EGYPT_PHONE_REGEX.test(val)),
    paymentMethod: z.literal('cash_on_delivery').optional(),
    notes: z
      .string()
      .transform((val) => sanitizeUserText(val, 500))
      .optional(),
    idempotencyKey: z
      .string()
      .transform((val) => sanitizeUserText(val, 100))
      .refine((val) => !val || IDEMPOTENCY_KEY_REGEX.test(val))
      .optional(),
  })
  .strict();

export const verifyDeliveryPinBodySchema = z
  .object({
    orderId: sanitizedString(1, 80),
    pin: z
      .string()
      .transform((val) => val.trim())
      .refine((val) => /^\d{4}$/.test(val)),
  })
  .strict();

export const walletActionBodySchema = z
  .object({
    action: z.enum(['grant_welcome', 'cashback', 'topup']),
    orderId: sanitizedString(1, 80).optional(),
    amount: z
      .number()
      .finite()
      .min(1)
      .max(5000)
      .refine((val) => Math.abs(Math.round(val * 100) - val * 100) < 1e-6)
      .optional(),
    targetUserId: sanitizedString(1, 80).optional(),
    description: z
      .string()
      .transform((val) => sanitizeUserText(val, 200))
      .optional(),
    idempotencyKey: z
      .string()
      .transform((val) => sanitizeUserText(val, 100))
      .refine((val) => IDEMPOTENCY_KEY_REGEX.test(val))
      .optional(),
  })
  .strict();

export const createReviewBodySchema = z
  .object({
    orderId: sanitizedString(1, 120),
    rating: z.number().int().min(1).max(5),
    productRating: z.number().int().min(1).max(5).optional(),
    deliveryRating: z.number().int().min(1).max(5).optional(),
    serviceRating: z.number().int().min(1).max(5).optional(),
    comment: z
      .string()
      .transform((val) => sanitizeUserText(val, 500))
      .optional(),
  })
  .strict();

export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;
export type VerifyDeliveryPinBody = z.infer<typeof verifyDeliveryPinBodySchema>;
export type WalletActionBody = z.infer<typeof walletActionBodySchema>;
export type CreateReviewBody = z.infer<typeof createReviewBodySchema>;

export function validatePostRequestAndBody<T>(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse & { status: (code: number) => typeof res; json: (body: unknown) => void },
  schema: z.ZodType<T>
): { ok: true; data: T } | { ok: false } {
  if (req.method === 'OPTIONS') {
    res.status(204).json({});
    return { ok: false };
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: SERVER_MESSAGES.METHOD_NOT_ALLOWED });
    return { ok: false };
  }

  const contentType = req.headers?.['content-type'];
  if (contentType && !String(contentType).toLowerCase().includes('application/json')) {
    res.status(400).json({ error: SERVER_MESSAGES.UNSUPPORTED_CONTENT_TYPE });
    return { ok: false };
  }

  const contentLengthHeader = req.headers?.['content-length'];
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > ORDER_LIMITS.MAX_REQUEST_BODY_BYTES) {
      res.status(400).json({ error: SERVER_MESSAGES.PAYLOAD_TOO_LARGE });
      return { ok: false };
    }
  }

  try {
    const serialized = JSON.stringify(req.body ?? {});
    if (Buffer.byteLength(serialized, 'utf8') > ORDER_LIMITS.MAX_REQUEST_BODY_BYTES) {
      res.status(400).json({ error: SERVER_MESSAGES.PAYLOAD_TOO_LARGE });
      return { ok: false };
    }
  } catch {
    res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
    return { ok: false };
  }

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: SERVER_MESSAGES.UNIFIED_VALIDATION_ERROR });
    return { ok: false };
  }

  return { ok: true, data: parsed.data };
}
