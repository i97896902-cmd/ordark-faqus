import { CustomerGpsLocation } from '../types';

const FAQOUS_ZONE_LANDMARKS = [
  { name: 'شارع الدروس - ميدان التحرير', latitude: 30.7328, longitude: 31.7981 },
  { name: 'حي المنشية الجديدة', latitude: 30.7362, longitude: 31.8015 },
  { name: 'الساحة الشعبية - وسط البلد', latitude: 30.7295, longitude: 31.8022 },
  { name: 'كفر البلاسي - طريق فاقوس', latitude: 30.7375, longitude: 31.7912 },
  { name: 'شارع أحمد حلمي - المحطة', latitude: 30.7308, longitude: 31.7945 },
  { name: 'كفر العدوي - منطقة الكافيهات', latitude: 30.7351, longitude: 31.8048 },
  { name: 'موقف مصر - المدخل الغربي', latitude: 30.7279, longitude: 31.7905 },
];

function resolveFaqousZoneFromCoords(lat: number, lng: number): string {
  let closest = FAQOUS_ZONE_LANDMARKS[0];
  let minDistance = Infinity;

  for (const zone of FAQOUS_ZONE_LANDMARKS) {
    const dist = Math.hypot(zone.latitude - lat, zone.longitude - lng);
    if (dist < minDistance) {
      minDistance = dist;
      closest = zone;
    }
  }

  if (minDistance < 0.035 && closest) {
    return closest.name;
  }
  return `موقع محدد (${lat.toFixed(4)}، ${lng.toFixed(4)})`;
}

export interface GeolocationCaptureResult {
  ok: boolean;
  coordinates?: CustomerGpsLocation;
  readableAddress?: string;
  errorCode?: 'UNSUPPORTED' | 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNKNOWN';
  errorMessage?: string;
}

export function isEgyptBoundingCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 22 &&
    lat <= 32 &&
    lng >= 24 &&
    lng <= 37
  );
}

/**
 * Formats an OpenStreetMap Nominatim response or Google Maps result into a clean Arabic address.
 */
export async function resolveReadableAddressFromCoords(
  lat: number,
  lng: number,
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number }
): Promise<string> {
  // 1. Try browser Google Maps Geocoder if loaded and configured
  if (typeof window !== 'undefined') {
    const g = (
      window as unknown as {
        google?: {
          maps?: {
            Geocoder?: new () => {
              geocode: (
                req: { location: { lat: number; lng: number }; language?: string },
                cb: (
                  results: { formatted_address?: string }[] | null,
                  status: string
                ) => void
              ) => void;
            };
          };
        };
      }
    ).google;
    if (g?.maps?.Geocoder) {
      try {
        const googleAddress = await new Promise<string | null>((resolve) => {
          const timer = setTimeout(() => resolve(null), 2500);
          const geocoder = new g.maps!.Geocoder!();
          geocoder.geocode({ location: { lat, lng }, language: 'ar' }, (results, status) => {
            clearTimeout(timer);
            if (status === 'OK' && results && results[0]?.formatted_address) {
              resolve(results[0].formatted_address.replace(/،\s*مصر$/, '').trim());
            } else {
              resolve(null);
            }
          });
        });
        if (googleAddress && googleAddress.length >= 4) {
          return googleAddress.slice(0, 260);
        }
      } catch {
        // Fall through to Nominatim
      }
    }
  }

  // 2. Fallback to OpenStreetMap Nominatim reverse geocoding in Arabic
  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (fetchFn) {
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timeoutMs = options?.timeoutMs ?? 3500;
    const timer = controller
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : undefined;

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lng))}&accept-language=ar`;
      const response = await fetchFn(url, {
        headers: {
          Accept: 'application/json',
        },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          display_name?: string;
          address?: {
            road?: string;
            neighbourhood?: string;
            suburb?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
          };
        };
        const addr = data.address;
        if (addr) {
          const parts = [
            addr.road,
            addr.neighbourhood || addr.suburb,
            addr.city || addr.town || addr.village,
            addr.state,
          ]
            .filter((p): p is string => Boolean(p && p.trim()))
            .slice(0, 3);
          if (parts.length > 0) {
            return parts.join('، ').slice(0, 260);
          }
        }
        if (data.display_name && data.display_name.trim().length >= 4) {
          return data.display_name
            .split(',')
            .slice(0, 3)
            .map((p) => p.trim())
            .filter(Boolean)
            .join('، ')
            .slice(0, 260);
        }
      }
    } catch {
      // Ignore network/abort error and use offline zone fallback
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // 3. Guaranteed offline Faqous zone fallback
  const zoneLabel = resolveFaqousZoneFromCoords(lat, lng);
  if (zoneLabel.startsWith('موقع GPS مباشر')) {
    return `فاقوس (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  }
  return `فاقوس - ${zoneLabel}`;
}

/**
 * Requests browser geolocation ONLY when called explicitly after customer consent.
 * Never throws or blocks ordering if permission is denied or browser is unsupported.
 */
export async function captureExplicitConsentedLocation(
  consentGranted: boolean
): Promise<GeolocationCaptureResult> {
  if (!consentGranted) {
    return {
      ok: false,
      errorCode: 'PERMISSION_DENIED',
      errorMessage: 'يرجى الموافقة على إذن تحديد الموقع أولاً، أو كتابة العنوان يدوياً.',
    };
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED',
      errorMessage: 'متصفحك لا يدعم تحديد الموقع تلقائياً — يمكنك كتابة العنوان يدوياً وإكمال الطلب عادي.',
    };
  }

  return new Promise<GeolocationCaptureResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const rawAccuracy = Number(position.coords.accuracy);
        const accuracyMeters =
          Number.isFinite(rawAccuracy) && rawAccuracy >= 0 ? Math.round(rawAccuracy) : 25;

        const coordinates: CustomerGpsLocation = {
          lat,
          lng,
          accuracyMeters,
          capturedAt: new Date().toISOString(),
          consentGranted: true,
        };

        const readableAddress = await resolveReadableAddressFromCoords(lat, lng);
        resolve({
          ok: true,
          coordinates,
          readableAddress,
        });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          resolve({
            ok: false,
            errorCode: 'PERMISSION_DENIED',
            errorMessage:
              'تم رفض إذن الموقع — لا تقلق، اكتب عنوانك يدوياً وأكمل الطلب بشكل طبيعي.',
          });
        } else if (geoErr.code === 2) {
          resolve({
            ok: false,
            errorCode: 'POSITION_UNAVAILABLE',
            errorMessage:
              'تعذر تحديد إشارة GPS حالياً — يمكنك كتابة عنوانك يدوياً وإكمال الطلب فوراً.',
          });
        } else if (geoErr.code === 3) {
          resolve({
            ok: false,
            errorCode: 'TIMEOUT',
            errorMessage:
              'استغرق تحديد الموقع وقتاً طويلاً — يمكنك كتابة العنوان يدوياً وإكمال الطلب.',
          });
        } else {
          resolve({
            ok: false,
            errorCode: 'UNKNOWN',
            errorMessage:
              'تعذر قراءة موقعك تلقائياً — اكتب العنوان يدوياً وأكمل طلبك بدون مشاكل.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 60_000,
      }
    );
  });
}
