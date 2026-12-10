import React from 'react';
import { Map, AdvancedMarker } from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, ShieldCheck, ShieldOff } from 'lucide-react';
import { CustomerGpsLocation } from '../types';

interface CustomerMiniMapProps {
  gpsLocation?: CustomerGpsLocation;
  address: string;
  customerName: string;
}

export const CustomerMiniMap: React.FC<CustomerMiniMapProps> = ({
  gpsLocation,
  address,
  customerName,
}) => {
  const hasGps = Boolean(
    gpsLocation &&
      gpsLocation.consentGranted &&
      Number.isFinite(gpsLocation.lat) &&
      Number.isFinite(gpsLocation.lng)
  );
  const googleMapsKey = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  if (!hasGps || !gpsLocation) {
    const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${address || 'فاقوس'} الشرقية مصر`
    )}`;
    return (
      <div className="rounded-[12px] border border-[#E6EBE8] bg-[#F8FAF9] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-[13px] font-bold text-[#4A5A52]">
            <ShieldOff className="w-4 h-4 text-[#6C7C74] shrink-0" />
            <span>لا توجد إحداثيات موقع محفوظة — العنوان مُدخل يدوياً</span>
          </div>
          <a
            href={searchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#0B6B4C] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>بحث عن العنوان في خرائط جوجل</span>
          </a>
        </div>
        <p className="text-[12px] text-[#6C7C74] leading-relaxed">
          طلب العميل التوصيل بكتابة العنوان يدوياً بدون تفعيل مشاركة الموقع الجغرافي.
        </p>
      </div>
    );
  }

  const { lat, lng, accuracyMeters } = gpsLocation;
  const googlePinUrl = `https://www.google.com/maps?q=${lat},${lng}`;
  const deltaLng = 0.0045;
  const deltaLat = 0.0035;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    `${lng - deltaLng},${lat - deltaLat},${lng + deltaLng},${lat + deltaLat}`
  )}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;

  return (
    <div className="rounded-[12px] border border-[#E6EBE8] overflow-hidden bg-white">
      <div className="px-3.5 py-2.5 bg-[#F8FAF9] border-b border-[#E6EBE8] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#0B6B4C]">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>موقع العميل الموثّق (دقة ±{Math.round(accuracyMeters || 0)} متر)</span>
        </div>
        <a
          href={googlePinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[12px] font-bold text-[#0B6B4C] hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>فتح في خرائط جوجل</span>
        </a>
      </div>

      <div className="relative w-full h-52 bg-[#EEF2F0]">
        {googleMapsKey ? (
          <Map
            defaultCenter={{ lat, lng }}
            center={{ lat, lng }}
            defaultZoom={16}
            mapId="DEMO_MAP_ID"
            gestureHandling="cooperative"
            disableDefaultUI={true}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={{ lat, lng }} title={customerName}>
              <div className="w-8 h-8 rounded-full bg-[#0B6B4C] text-white border-2 border-white shadow-md flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
            </AdvancedMarker>
          </Map>
        ) : (
          <iframe
            title={`خريطة موقع ${customerName}`}
            src={osmEmbedUrl}
            loading="lazy"
            className="w-full h-full border-0"
          />
        )}
      </div>

      <div className="px-3.5 py-2 bg-white border-t border-[#E6EBE8] flex items-center justify-between gap-2 text-[11.5px] text-[#6C7C74]">
        <span className="truncate">{address}</span>
        <span dir="ltr" className="font-mono shrink-0 text-[#17231E]">
          {lat.toFixed(5)}, {lng.toFixed(5)}
        </span>
      </div>
    </div>
  );
};
