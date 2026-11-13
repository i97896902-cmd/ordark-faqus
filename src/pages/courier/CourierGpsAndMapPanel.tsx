import React from 'react';
import { Map, AdvancedMarker, MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  Bike,
  MapPin,
  Navigation,
  CheckCircle2,
  Compass,
  Play,
  Square,
  ExternalLink,
} from 'lucide-react';
import { DeliveryCourier, Order } from '../../types';
import {
  FAQOUS_ZONES,
  resolveFaqousZoneFromCoords,
  updateCourierLocationAndStatus,
} from '../../services/courierService';

interface CourierGpsAndMapPanelProps {
  activeCourier: DeliveryCourier;
  myActiveOrders: Order[];
  isWatchingBrowserGps: boolean;
  isSimulatingMovement: boolean;
  setIsSimulatingMovement: React.Dispatch<React.SetStateAction<boolean>>;
  gpsStatusMessage: string | null;
  setGpsStatusMessage: (msg: string | null) => void;
  onToggleRealGps: () => void;
  onSelectFaqousZone: (zone: (typeof FAQOUS_ZONES)[number]) => void;
}

export const CourierGpsAndMapPanel: React.FC<CourierGpsAndMapPanelProps> = ({
  activeCourier,
  myActiveOrders,
  isWatchingBrowserGps,
  isSimulatingMovement,
  setIsSimulatingMovement,
  gpsStatusMessage,
  setGpsStatusMessage,
  onToggleRealGps,
  onSelectFaqousZone,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Live GPS Controls & Quick Faqous Street Check-in */}
      <div className="lg:col-span-7 bg-white rounded-[14px] p-5 sm:p-6 border border-sand space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-sand pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">
                مشاركة وبث موقعي الجغرافي المباشر للإدارة (Live GPS)
              </h3>
              <p className="text-[13px] text-ink-muted">
                يظهر موقعك فوراً على خريطة رادار الإدارة ولدى العميل أثناء توصيل الطلب
              </p>
            </div>
          </div>

          <span className="text-[13px] font-mono text-ink-muted bg-paper px-2.5 py-1 rounded-lg">
            آخر تحديث:{' '}
            {new Date(activeCourier.lastLocationUpdate).toLocaleTimeString('ar-EG', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>

        {/* Primary GPS Broadcast Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={onToggleRealGps}
            className={`p-3.5 rounded-[14px] border-2 text-xs font-bold flex items-center justify-center gap-2.5 transition-all ${
              isWatchingBrowserGps
                ? 'bg-brand text-white border-brand ring-4 ring-brand/20'
                : 'bg-brand-light hover:bg-brand-light text-brand border-brand'
            }`}
          >
            <Compass className={`w-5 h-5 ${isWatchingBrowserGps ? 'animate-spin' : ''}`} />
            <span>
              {isWatchingBrowserGps
                ? 'بث GPS الحقيقي نشط الآن (إيقاف)'
                : 'تفعيل بث GPS الفعلي من هاتفي'}
            </span>
          </button>

          <button
            onClick={() => setIsSimulatingMovement((prev) => !prev)}
            className={`p-3.5 rounded-[14px] border-2 text-xs font-bold flex items-center justify-center gap-2.5 transition-all ${
              isSimulatingMovement
                ? 'bg-warning text-ink border-sand ring-4 ring-warning/20'
                : 'bg-ink hover:bg-ink text-white border-slate-900'
            }`}
          >
            {isSimulatingMovement ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>إيقاف محاكاة التحرك الحي</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current text-warning" />
                <span>محاكاة تحرك الكابتن في شوارع فاقوس</span>
              </>
            )}
          </button>
        </div>

        {gpsStatusMessage && (
          <div className="p-3 rounded-[14px] bg-brand-light border border-brand text-xs text-brand font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
            <span>{gpsStatusMessage}</span>
          </div>
        )}

        {/* Quick Faqous Street / Zone Selector */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink">
              أو حدد موقعك الحالي في فاقوس بضغطة واحدة (تحديث فوري للإدارة):
            </span>
            <span className="text-[13px] font-mono text-ink-muted">
              {activeCourier.latitude.toFixed(4)}, {activeCourier.longitude.toFixed(4)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FAQOUS_ZONES.map((zone) => {
              const isCurrentZone = activeCourier.currentZone === zone.name;
              return (
                <button
                  key={zone.id}
                  onClick={() => onSelectFaqousZone(zone)}
                  className={`p-2.5 rounded-[8px] border text-start text-xs font-bold flex items-center justify-between transition-all ${
                    isCurrentZone
                      ? 'bg-brand text-white border-brand'
                      : 'bg-paper hover:bg-brand-light text-ink border-sand'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <MapPin
                      className={`w-4 h-4 shrink-0 ${
                        isCurrentZone ? 'text-warning' : 'text-brand'
                      }`}
                    />
                    <span className="truncate">{zone.name}</span>
                  </div>
                  {isCurrentZone && (
                    <span className="text-[13px] px-2 py-0.5 rounded-full bg-white/20 text-white font-bold shrink-0">
                      موقعك الآن
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Interactive Google Maps Preview for the Courier */}
      <div className="lg:col-span-5 bg-ink rounded-[14px] p-4 sm:p-5 border border-sand text-white flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs font-bold text-paper">
              خريطة Google Maps المباشرة (اضغط بالخريطة لتحديث موقعك)
            </span>
          </div>
          <a
            href={`https://www.google.com/maps?q=${activeCourier.latitude},${activeCourier.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13px] font-bold text-warning hover:underline flex items-center gap-1"
          >
            <span>فتح في Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="relative w-full h-64 rounded-[14px] border border-sand overflow-hidden">
          <Map
            defaultCenter={{ lat: activeCourier.latitude, lng: activeCourier.longitude }}
            defaultZoom={15}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            disableDefaultUI={false}
            style={{ width: '100%', height: '100%' }}
            onClick={async (e: MapMouseEvent) => {
              if (!e.detail.latLng) return;
              const lat = Number(e.detail.latLng.lat.toFixed(6));
              const lng = Number(e.detail.latLng.lng.toFixed(6));
              const zoneName = resolveFaqousZoneFromCoords(lat, lng);
              await updateCourierLocationAndStatus(
                activeCourier.id,
                {
                  latitude: lat,
                  longitude: lng,
                  currentZone: zoneName,
                  speedKmh: 26,
                  accuracyMeters: 5,
                  isLiveGpsActive: true,
                },
                myActiveOrders[0] || null
              );
              setGpsStatusMessage(
                `تم تحديد موقعك على Google Maps (${zoneName}) وإرساله للإدارة والعميل ✓`
              );
            }}
          >
            <AdvancedMarker
              position={{ lat: activeCourier.latitude, lng: activeCourier.longitude }}
              title={`${activeCourier.name} (${activeCourier.code})`}
            >
              <div className="flex flex-col items-center">
                <div className="px-2.5 py-0.5 rounded-full bg-ink border border-brand text-[13px] font-bold text-paper mb-1 whitespace-nowrap">
                  {activeCourier.name} ({activeCourier.code})
                </div>
                <div className="relative flex items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-10 w-10 rounded-full bg-emerald-400 opacity-50" />
                  <div className="w-9 h-9 rounded-full bg-brand border-2 border-white text-white flex items-center justify-center">
                    <Bike className="w-5 h-5" />
                  </div>
                </div>
              </div>
            </AdvancedMarker>
          </Map>

          <div className="absolute bottom-2.5 start-2.5 end-2.5 bg-ink/85 backdrop-blur-md p-2.5 rounded-[8px] border border-sand flex items-center justify-between text-[13px] pointer-events-none">
            <div className="truncate">
              <span className="text-ink-muted">المنطقة: </span>
              <span className="font-bold text-warning">{activeCourier.currentZone}</span>
            </div>
            <span className="font-mono text-paper shrink-0">
              {activeCourier.speedKmh || 0} كم/س
            </span>
          </div>
        </div>

        <div className="text-[13px] text-ink-muted flex items-center justify-between">
          <span>إحداثيات Google Maps المباشرة:</span>
          <span className="font-mono text-slate-200">
            {activeCourier.latitude.toFixed(5)}° N, {activeCourier.longitude.toFixed(5)}° E
          </span>
        </div>
      </div>
    </div>
  );
};
