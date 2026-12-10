import React, { useState } from 'react';
import { Crosshair, MapPin, ShieldCheck, Trash2, Loader2, Info } from 'lucide-react';
import { CustomerGpsLocation } from '../types';
import { captureExplicitConsentedLocation } from '../utils/browserGeolocation';

interface ConsentGeolocationCardProps {
  gpsLocation: CustomerGpsLocation | null;
  onGpsLocationChange: (coords: CustomerGpsLocation | null) => void;
  onResolvedAddress: (readableAddress: string) => void;
}

export const ConsentGeolocationCard: React.FC<ConsentGeolocationCardProps> = ({
  gpsLocation,
  onGpsLocationChange,
  onResolvedAddress,
}) => {
  const [consentChecked, setConsentChecked] = useState<boolean>(
    Boolean(gpsLocation?.consentGranted)
  );
  const [locating, setLocating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isFallbackNotice, setIsFallbackNotice] = useState(false);

  const handleCaptureLocation = async () => {
    if (!consentChecked) {
      setIsFallbackNotice(true);
      setStatusMessage(
        'من فضلك ضع علامة الموافقة أولاً لتحديد موقعك تلقائياً، أو اكتب عنوانك يدوياً وأكمل الطلب عادي.'
      );
      return;
    }

    setLocating(true);
    setStatusMessage(null);
    setIsFallbackNotice(false);

    const result = await captureExplicitConsentedLocation(true);
    setLocating(false);

    if (result.ok && result.coordinates) {
      onGpsLocationChange(result.coordinates);
      if (result.readableAddress) {
        onResolvedAddress(result.readableAddress);
      }
      setIsFallbackNotice(false);
      setStatusMessage(
        `تم تحديد موقعك وتحويله لعنوان بنجاح (دقة القياس ±${result.coordinates.accuracyMeters} متر).`
      );
    } else {
      onGpsLocationChange(null);
      setIsFallbackNotice(true);
      setStatusMessage(
        result.errorMessage ||
          'تعذر تحديد الموقع تلقائياً — يمكنك كتابة عنوانك يدوياً وإكمال الطلب عادي.'
      );
    }
  };

  const handleClearGps = () => {
    onGpsLocationChange(null);
    setConsentChecked(false);
    setStatusMessage(null);
    setIsFallbackNotice(false);
  };

  return (
    <div className="rounded-[12px] border border-sand bg-paper/70 p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-[13px] font-bold text-ink">
          <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
          <span>تحديد الموقع عبر GPS (اختياري وبموافقتك الصريحة)</span>
        </div>

        {gpsLocation && (
          <button
            type="button"
            onClick={handleClearGps}
            className="inline-flex items-center gap-1 text-[12px] font-bold text-ink-muted hover:text-danger px-2 py-1 rounded-[8px] hover:bg-white transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>مسح الموقع</span>
          </button>
        )}
      </div>

      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={consentChecked}
          onChange={(e) => {
            const next = e.target.checked;
            setConsentChecked(next);
            if (!next && gpsLocation) {
              onGpsLocationChange(null);
              setStatusMessage(null);
            }
          }}
          className="mt-1 w-4 h-4 accent-[#0B6B4C] rounded cursor-pointer shrink-0"
        />
        <span className="text-[12.5px] leading-relaxed text-ink-soft">
          أوافق على استخدام موقعي الحالي من المتصفح وتحويله لعنوان مقروء وحفظ إحداثيات التوصيل مع هذا الطلب لتسريع توصيل طلبك بدقة.
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCaptureLocation}
          disabled={locating}
          className="min-h-[40px] px-3.5 py-2 rounded-[8px] bg-white hover:bg-brand-light text-brand border border-brand/30 text-[13px] font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Crosshair className="w-4 h-4" />
          )}
          <span>
            {locating
              ? 'جارٍ قراءة الموقع وتحويله لعنوان...'
              : gpsLocation
              ? 'تحديث موقعي الحالي'
              : 'تحديد موقعي التلقائي الآن'}
          </span>
        </button>

        {gpsLocation && (
          <span
            dir="ltr"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-brand-light text-brand text-[12px] font-mono font-bold"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {gpsLocation.lat.toFixed(5)}, {gpsLocation.lng.toFixed(5)} (±{gpsLocation.accuracyMeters}m)
            </span>
          </span>
        )}
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`p-2.5 rounded-[8px] text-[12.5px] flex items-start gap-2 ${
            isFallbackNotice
              ? 'bg-warning-light/70 border border-warning/30 text-ink'
              : 'bg-brand-light/70 border border-brand/25 text-brand-deep'
          }`}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}
    </div>
  );
};
