/**
 * Pure deterministic hashing helpers for courier phone + access code
 * and client-side delivery PIN verification without exposing plaintext secrets.
 */

export function normalizeCourierPhone(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let converted = '';
  for (const ch of String(input || '')) {
    const arIdx = arabicDigits.indexOf(ch);
    const faIdx = persianDigits.indexOf(ch);
    if (arIdx !== -1) {
      converted += String(arIdx);
    } else if (faIdx !== -1) {
      converted += String(faIdx);
    } else {
      converted += ch;
    }
  }
  let digits = converted.replace(/\D/g, '');
  if (digits.startsWith('0020')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('20') && digits.length === 12) {
    digits = '0' + digits.slice(2);
  } else if (digits.length === 10 && /^1[0125]\d{8}$/.test(digits)) {
    digits = '0' + digits;
  }
  return digits;
}

export function normalizeNumericCode(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let converted = '';
  for (const ch of String(input || '')) {
    const arIdx = arabicDigits.indexOf(ch);
    const faIdx = persianDigits.indexOf(ch);
    if (arIdx !== -1) {
      converted += String(arIdx);
    } else if (faIdx !== -1) {
      converted += String(faIdx);
    } else {
      converted += ch;
    }
  }
  return converted.replace(/\D/g, '');
}

/**
 * Synchronous FNV-1a + mixing deterministic digest (64-bit hex) so it works uniformly
 * across SSR/Vitest/HTTP/HTTPS browser contexts without requiring async subtle crypto.
 */
function deterministicDigest(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i * 31) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function computeCourierAccessCodeHash(phone: string, code: string): string {
  const normPhone = normalizeCourierPhone(phone);
  const normCode = normalizeNumericCode(code);
  return deterministicDigest(`orderak-courier-auth-v1:${normPhone}:${normCode}`);
}

export function computeOrderDeliveryPinHash(orderId: string, pin: string): string {
  const cleanOrderId = String(orderId || '').trim();
  const cleanPin = normalizeNumericCode(pin).slice(0, 4);
  return deterministicDigest(`orderak-delivery-pin-v1:${cleanOrderId}:${cleanPin}`);
}

export function generateNumericAccessCode(length = 4): string {
  const min = Math.pow(10, Math.max(3, length - 1));
  const max = Math.pow(10, length) - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}
