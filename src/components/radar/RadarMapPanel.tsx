import React from 'react';
import { Map, AdvancedMarker, InfoWindow, MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  Bike,
  MapPin,
  Plus,
  ExternalLink,
  Compass,
  Eye,
} from 'lucide-react';
import { DeliveryCourier } from '../../types';
import {
  FAQOUS_ZONES,
  resolveFaqousZoneFromCoords,
  updateCourierLocationAndStatus,
} from '../../services/courierService';

interface RadarMapPanelProps {
  couriers: DeliveryCourier[];
  selectedCourier: DeliveryCourier | null;
  showInfoWindow: boolean;
  setShowInfoWindow: (val: boolean) => void;
  clickToRelocateMode: boolean;
  setClickToRelocateMode: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectCourierId: (id: string) => void;
  onOpenAddModal: () => void;
  onOpenCourierPortal: (courierId: string) => void;
}

export const RadarMapPanel: React.FC<RadarMapPanelProps> = ({
  couriers,
  selectedCourier,
  showInfoWindow,
  setShowInfoWindow,
  clickToRelocateMode,
  setClickToRelocateMode,
  onSelectCourierId,
  onOpenAddModal,
  onOpenCourierPortal,
}) => {
  return (
    <div className="bg-ink rounded-[14px] overflow-hidden border border-sand text-white">
      <div className="p-4 sm:p-5 bg-ink/90 border-b border-sand flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-brand"></span>
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-paper" />
              <span>خريطة Google Maps الحية لتتبع مواقع الكباتن في فاقوس (Live Fleet GPS)</span>
            </h3>
            <p className="text-[13px] text-ink-muted">
              اضغط على أي كابتن على خريطة جوجل لمعرفة إحداثياته الدقيقة، أو فعّل وضع تحديد الموقع لنقله مباشرة على الخريطة
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {selectedCourier && (
            <button
              onClick={() => setClickToRelocateMode((prev) => !prev)}
              className={`px-3.5 py-2.5 rounded-[14px] text-xs font-bold flex items-center gap-1.5 border transition-all ${
                clickToRelocateMode
                  ? 'bg-warning text-ink border-sand'
                  : 'bg-ink hover:bg-ink text-warning border-sand'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>
                {clickToRelocateMode
                  ? `اضغط في أي مكان بالخريطة لنقل ${selectedCourier.name.replace('كابتن ', '')}`
                  : 'تحديد موقع الكابتن بالضغط على الخريطة'}
              </span>
            </button>
          )}

          <button
            onClick={onOpenAddModal}
            className="px-4 py-2.5 rounded-[14px] bg-brand hover:bg-brand text-white text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة عامل توصيل جديد</span>
          </button>
        </div>
      </div>

      <div className="relative w-full h-80 sm:h-96 overflow-hidden">
        <Map
          defaultCenter={{ lat: 30.7328, lng: 31.7981 }}
          defaultZoom={14}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          gestureHandling="greedy"
          disableDefaultUI={false}
          style={{ width: '100%', height: '100%' }}
          onClick={(e: MapMouseEvent) => {
            if (clickToRelocateMode && selectedCourier && e.detail.latLng) {
              const lat = Number(e.detail.latLng.lat.toFixed(6));
              const lng = Number(e.detail.latLng.lng.toFixed(6));
              const zoneName = resolveFaqousZoneFromCoords(lat, lng);
              updateCourierLocationAndStatus(selectedCourier.id, {
                latitude: lat,
                longitude: lng,
                currentZone: zoneName,
                isLiveGpsActive: true,
              });
              setClickToRelocateMode(false);
            }
          }}
        >
          {couriers.map((courier) => {
            const isSelected = selectedCourier?.id === courier.id;
            const badgeBg =
              courier.status === 'available'
                ? 'bg-brand border-brand'
                : courier.status === 'busy'
                ? 'bg-warning border-sand'
                : 'bg-slate-600 border-sand';

            return (
              <AdvancedMarker
                key={courier.id}
                position={{ lat: courier.latitude, lng: courier.longitude }}
                onClick={() => {
                  onSelectCourierId(courier.id);
                  setShowInfoWindow(true);
                }}
                title={`${courier.name} (${courier.code})`}
              >
                <div
                  className={`flex flex-col items-center cursor-pointer transition-transform ${
                    isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                  }`}
                >
                  <div
                    className={`px-2 py-0.5 rounded-full text-[13px] font-bold text-white mb-1 whitespace-nowrap border ${
                      isSelected ? 'bg-ink border-brand text-paper' : 'bg-ink/90 border-sand'
                    }`}
                  >
                    {courier.name.replace('كابتن ', '')} ({courier.code})
                  </div>
                  <div className="relative flex items-center justify-center">
                    {(courier.isLiveGpsActive || isSelected) && (
                      <span
                        className={`animate-ping absolute inline-flex h-10 w-10 rounded-full opacity-50 ${
                          courier.status === 'available'
                            ? 'bg-emerald-400'
                            : courier.status === 'busy'
                            ? 'bg-warning-light'
                            : 'bg-slate-400'
                        }`}
                      />
                    )}
                    <div
                      className={`w-9 h-9 rounded-full ${badgeBg} border-2 text-white flex items-center justify-center`}
                    >
                      <Bike className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              </AdvancedMarker>
            );
          })}

          {selectedCourier && showInfoWindow && (
            <InfoWindow
              position={{
                lat: selectedCourier.latitude,
                lng: selectedCourier.longitude,
              }}
              pixelOffset={[0, -45]}
              onCloseClick={() => setShowInfoWindow(false)}
            >
              <div
                className="p-1 text-ink text-start font-cairo min-w-[210px] space-y-1.5"
                dir="rtl"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">{selectedCourier.name}</span>
                  <span className="text-[13px] font-mono font-bold px-1.5 py-0.5 rounded bg-brand-light text-brand">
                    {selectedCourier.code}
                  </span>
                </div>
                <div className="text-[13px] text-ink-muted font-bold">
                  📍 {selectedCourier.currentZone}
                </div>
                <div className="text-[13px] text-ink-muted font-mono">
                  {selectedCourier.latitude.toFixed(5)}, {selectedCourier.longitude.toFixed(5)} • السرعة:{' '}
                  {selectedCourier.speedKmh || 0} كم/س
                </div>
                <div className="pt-1 flex items-center gap-1.5">
                  <button
                    onClick={() => onOpenCourierPortal(selectedCourier.id)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-brand hover:bg-brand text-white text-[13px] font-bold text-center transition-colors"
                  >
                    فتح صفحة المندوب الخاصة
                  </button>
                </div>
              </div>
            </InfoWindow>
          )}
        </Map>

        <div className="absolute top-3 end-3 bg-ink/85 backdrop-blur-md px-3 py-2 rounded-[14px] border border-sand flex items-center gap-3 text-[13px] pointer-events-none">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand" />
            <span className="text-slate-200 font-bold">متاح</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-warning" />
            <span className="text-slate-200 font-bold">في مهمة توصيل</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
            <span className="text-slate-200 font-bold">استراحة</span>
          </div>
        </div>
      </div>

      {selectedCourier && (
        <div className="p-4 sm:p-5 bg-ink border-t border-sand flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-[14px] bg-brand/20 border border-brand text-paper flex items-center justify-center font-bold">
              <Bike className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-warning-light text-warning">
                  {selectedCourier.code}
                </span>
                <h4 className="text-sm sm:text-base font-bold text-white">
                  {selectedCourier.name}
                </h4>
                <span className="text-[13px] text-paper font-bold flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {selectedCourier.currentZone}
                </span>
              </div>

              <div className="flex items-center flex-wrap gap-3 text-[13px] text-ink-muted">
                <span className="font-mono text-ink-muted">
                  GPS: {selectedCourier.latitude.toFixed(5)}, {selectedCourier.longitude.toFixed(5)}
                </span>
                <span>•</span>
                <span>السرعة: {selectedCourier.speedKmh || 0} كم/س</span>
                <span>•</span>
                <span>
                  آخر إشارة:{' '}
                  {new Date(selectedCourier.lastLocationUpdate).toLocaleTimeString('ar-EG', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <select
              value=""
              onChange={(e) => {
                const z = FAQOUS_ZONES.find((item) => item.id === e.target.value);
                if (z) {
                  updateCourierLocationAndStatus(selectedCourier.id, {
                    latitude: z.latitude,
                    longitude: z.longitude,
                    currentZone: z.name,
                    isLiveGpsActive: true,
                  });
                }
              }}
              className="bg-ink hover:bg-ink text-white text-xs font-bold px-3 py-2.5 rounded-[8px] border border-sand focus:outline-none"
            >
              <option value="" disabled>
                تحديث موقعه من الإدارة...
              </option>
              {FAQOUS_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  نقل إلى: {z.name}
                </option>
              ))}
            </select>

            <a
              href={`https://www.google.com/maps?q=${selectedCourier.latitude},${selectedCourier.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-[8px] bg-ink hover:bg-ink text-warning border border-sand text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>خرائط Google</span>
            </a>

            <button
              onClick={() => onOpenCourierPortal(selectedCourier.id)}
              className="px-4 py-2.5 rounded-[8px] bg-brand hover:bg-brand text-white text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>فتح صفحة المندوب الخاصة</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
