import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import { HeroSlideConfig } from '../types';
import { BANNER_LIMITS, sanitizeUserText } from '../../shared';

export interface BannerUploadResult {
  downloadUrl: string;
  storagePath: string;
}

export function validateBannerImageFile(file: Pick<File, 'name' | 'size' | 'type'>): {
  valid: boolean;
  error?: string;
} {
  const name = (file.name || '').toLowerCase().trim();
  const hasValidExt = BANNER_LIMITS.ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
  const mime = (file.type || '').toLowerCase().trim();
  const hasValidMime =
    !mime ||
    (BANNER_LIMITS.ALLOWED_MIME_TYPES as ReadonlyArray<string>).includes(mime);

  if (!hasValidExt || !hasValidMime) {
    return {
      valid: false,
      error: 'امتداد الصورة غير مدعوم. الصيغ المسموحة: JPG, JPEG, PNG, WEBP, AVIF فقط.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'ملف الصورة المختار فارغ.' };
  }

  if (file.size > BANNER_LIMITS.MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).',
    };
  }

  return { valid: true };
}

export function normalizeBannerImageUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;

  const withEncodedSpaces = trimmed.replace(/\s+/g, '%20');
  try {
    const parsed = new URL(withEncodedSpaces);
    const host = parsed.hostname.toLowerCase();

    // Google Drive share links -> direct lh3 image endpoint
    if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idFromQuery = parsed.searchParams.get('id');
      const fileId = fileMatch?.[1] || idFromQuery;
      if (fileId) {
        return `https://lh3.googleusercontent.com/d/${fileId}`;
      }
    }

    // Dropbox share links -> raw direct asset
    if (host === 'www.dropbox.com' || host === 'dropbox.com') {
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    }

    // GitHub blob URL -> raw.githubusercontent.com
    if (host === 'github.com' && parsed.pathname.includes('/blob/')) {
      const rawPath = parsed.pathname.replace('/blob/', '/');
      return `https://raw.githubusercontent.com${rawPath}`;
    }

    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function validateBannerImageUrl(url: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'يرجى إدخال رابط الصورة أو رفع صورة من جهازك.' };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('blob:') ||
    trimmed.startsWith('//')
  ) {
    return {
      valid: false,
      error: 'لا يُسمح بحفظ صور Base64 أو روابط غير صالحة في قاعدة البيانات.',
    };
  }

  const normalized = normalizeBannerImageUrl(trimmed);

  if (normalized.startsWith('/')) {
    return { valid: true, normalizedUrl: normalized };
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        error: 'يجب أن يبدأ رابط الصورة بـ https:// لضمان الأمان.',
      };
    }
    return { valid: true, normalizedUrl: normalized };
  } catch {
    return { valid: false, error: 'صيغة رابط الصورة غير صحيحة.' };
  }
}

export function validateBannerLinkUrl(linkUrl: string): { valid: boolean; error?: string } {
  const trimmed = (linkUrl || '').trim();
  if (!trimmed) return { valid: true };

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.startsWith('//')
  ) {
    return { valid: false, error: 'الرابط المحدد غير مسموح به أمنياً.' };
  }

  if ((trimmed.startsWith('/') && !trimmed.startsWith('//')) || trimmed.startsWith('#')) {
    return { valid: true };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true };
    }
  } catch {
    // fall through
  }

  return {
    valid: false,
    error: 'يرجى إدخال رابط يبدأ بـ https:// أو مسار داخلي يبدأ بـ /',
  };
}

async function optimizeImageToWebP(file: File, maxWidth: number): Promise<Blob> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function' ||
    file.type === 'image/webp' ||
    file.type === 'image/avif'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.86)
    );
    return webpBlob && webpBlob.size > 0 ? webpBlob : file;
  } catch {
    return file;
  }
}

export function formatStorageUploadError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const serverResponse =
    typeof err === 'object' && err !== null && 'customData' in err
      ? String(
          ((err as { customData?: { serverResponse?: unknown } }).customData?.serverResponse ??
            '') || ''
        )
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${serverResponse} ${rawMsg}`.toLowerCase();

  if (code === 'storage/unauthenticated') {
    return new Error('يجب تسجيل الدخول بحساب المشرف أولاً قبل رفع الصور.');
  }
  if (code === 'storage/unauthorized') {
    return new Error(
      'صلاحيات Firebase Storage ترفض الرفع حالياً. تأكد من نشر قواعد storage.rules في Firebase Console ومن صلاحية حساب المشرف.'
    );
  }
  if (
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unknown' ||
    combined.includes('404') ||
    combined.includes('not found') ||
    combined.includes('storage/unknown')
  ) {
    return new Error(
      'خدمة Firebase Storage غير مفعّلة بعد على المشروع أو لم يتم إعداد CORS/الـ Bucket في Firebase Console. قم بتفعيل Storage في Firebase Console أو استخدم خيار «Image URL (رابط مباشر)» لإضافة الصورة فوراً.'
    );
  }
  if (code === 'storage/quota-exceeded') {
    return new Error('تم تجاوز المساحة المجانية المتاحة في Firebase Storage.');
  }
  if (code === 'storage/canceled' || code === 'storage/retry-limit-exceeded') {
    return new Error('انتهت مهلة رفع الصورة أو تم إلغاء الاتصال. تأكد من الإنترنت وأعد المحاولة.');
  }
  return new Error(rawMsg || 'تعذر رفع الصورة إلى الخادم، يرجى المحاولة مرة أخرى.');
}

export async function uploadBannerImage(
  file: File,
  slideId: string,
  variant: 'desktop' | 'mobile' = 'desktop'
): Promise<BannerUploadResult> {
  const check = validateBannerImageFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'ملف الصورة غير صالح.');
  }

  if (!auth.currentUser) {
    throw new Error('يجب تسجيل الدخول بحساب المشرف أولاً لرفع صور البانرات.');
  }

  const maxWidth = variant === 'mobile' ? 960 : 1600;
  const processedBlob = await optimizeImageToWebP(file, maxWidth);
  const safeSlideId = sanitizeUserText(slideId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'banner';
  const isWebp = processedBlob.type === 'image/webp';
  const ext = isWebp ? 'webp' : (file.name.split('.').pop() || 'png').toLowerCase();
  const storagePath = `banners/${safeSlideId}/${variant}-${Date.now()}.${ext}`;
  const storageRef = ref(storage, storagePath);

  try {
    await uploadBytes(storageRef, processedBlob, {
      contentType: processedBlob.type || file.type || 'image/webp',
      cacheControl: 'public,max-age=31536000',
    });

    const downloadUrl = await getDownloadURL(storageRef);
    return { downloadUrl, storagePath };
  } catch (error) {
    throw formatStorageUploadError(error);
  }
}

export async function deleteBannerStorageAsset(storagePath?: string): Promise<void> {
  if (!storagePath || !storagePath.startsWith('banners/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Asset might already be deleted or inaccessible; non-fatal cleanup
  }
}

export function sortHeroSlides(slides: HeroSlideConfig[]): HeroSlideConfig[] {
  return [...slides]
    .map((s, idx) => ({
      ...s,
      order: typeof s.order === 'number' && Number.isFinite(s.order) ? s.order : idx + 1,
      isActive: s.isActive !== false,
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((s, idx) => ({ ...s, order: idx + 1 }));
}

export function moveHeroSlideOrder(
  slides: HeroSlideConfig[],
  slideId: string,
  direction: 'up' | 'down'
): HeroSlideConfig[] {
  const ordered = sortHeroSlides(slides);
  const idx = ordered.findIndex((s) => s.id === slideId);
  if (idx < 0) return ordered;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= ordered.length) return ordered;

  const swapped = [...ordered];
  const current = swapped[idx];
  const target = swapped[targetIdx];
  if (!current || !target) return ordered;

  swapped[idx] = target;
  swapped[targetIdx] = current;
  return swapped.map((s, i) => ({ ...s, order: i + 1 }));
}
