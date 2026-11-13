import React from 'react';
import {
  Bike,
  Phone,
  Navigation,
  ShieldCheck,
  Volume2,
  VolumeX,
  ExternalLink,
  Radio,
  Gauge,
  Compass,
  Maximize2,
  Play,
  Pause,
  LocateFixed,
} from 'lucide-react';
import { Order } from '../types';
import {
  LatLngPoint,
  useLiveTrackerController,
} from './tracker/useLiveTrackerController';
import { TrackerMapCanvas } from './tracker/TrackerMapCanvas';

export type { LatLngPoint };

interface LiveCourierTrackerProps {
  order: Order;
  onCallCourier?: (phone: string) => void;
}

export const LiveCourierTracker: React.FC<LiveCourierTrackerProps> = ({
  order,
  onCallCourier,
}) => {
  const ctrl = useLiveTrackerController(order);

  return (
    <div className="bg-ink rounded-[14px] overflow-hidden border border-sand text-white">
      {/* Header bar with live GPS status & interactive controls */}
      <div className="px-4 sm:px-5 py-3.5 bg-ink/90 border-b border-sand flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${
                ctrl.gpsPulseFlash ? 'bg-warning-light' : 'bg-emerald-400'
              } opacity-75`}
            ></span>
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                ctrl.gpsPulseFlash ? 'bg-warning-light' : 'bg-brand'
              }`}
            ></span>
          </span>
          <div>
            <span className="text-xs font-bold tracking-wide text-paper flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              تتبع موقع عامل التوصيل بالوقت الفعلي (Google Maps Live)
            </span>
            <span className="text-[13px] text-ink-muted block">
              آخر تحديث للإحداثيات:{' '}
              <span className="font-mono text-ink-muted">
                {ctrl.lastUpdateTimeFormatted}
              </span>{' '}
              •{' '}
              <span className="font-mono text-warning">
                {ctrl.courier.latitude.toFixed(4)}, {ctrl.courier.longitude.toFixed(4)}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => ctrl.setAutoFollow((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-[8px] text-[13px] font-bold flex items-center gap-1.5 border transition-all ${
              ctrl.autoFollow
                ? 'bg-brand/20 text-paper border-brand'
                : 'bg-ink text-ink-muted border-sand hover:text-white'
            }`}
            title="تحريك الخريطة تلقائياً مع حركة المندوب"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{ctrl.autoFollow ? 'تتبع الكاميرا نشط' : 'تتبع الكاميرا متوقف'}</span>
          </button>

          {order.status !== 'delivered' && (
            <button
              type="button"
              onClick={() => ctrl.setIsSimulatingMove((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-[8px] text-[13px] font-bold flex items-center gap-1.5 border transition-all ${
                ctrl.isSimulatingMove
                  ? 'bg-warning/20 text-warning border-sand'
                  : 'bg-ink text-ink-muted border-sand hover:bg-ink'
              }`}
              title="تشغيل أو إيقاف محاكاة تحرك المندوب على الخريطة في الوقت الفعلي"
            >
              {ctrl.isSimulatingMove ? (
                <>
                  <Pause className="w-3 h-3 text-warning" />
                  <span>إيقاف المحاكاة</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-paper" />
                  <span>محاكاة تحرك الكابتن</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              ctrl.setAutoFollow(false);
              ctrl.setFitBoundsTrigger((c) => c + 1);
            }}
            className="p-1.5 rounded-[8px] bg-ink hover:bg-ink text-ink-muted border border-sand transition-colors"
            title="عرض المسار بالكامل بين المتجر والمندوب والعميل"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => ctrl.setSoundEnabled(!ctrl.soundEnabled)}
            className="p-1.5 rounded-[8px] text-ink-muted hover:text-white bg-ink hover:bg-ink border border-sand transition-colors"
            title={
              ctrl.soundEnabled ? 'كتم التنبيهات الصوتية' : 'تفعيل التنبيهات الصوتية'
            }
          >
            {ctrl.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-paper" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Live Telemetry Strip above Map */}
      <div className="grid grid-cols-3 divide-x divide-x-reverse divide-sand bg-ink/90 border-b border-sand text-center py-2 px-2">
        <div className="px-2">
          <span className="text-[13px] text-ink-muted block">المسافة المتبقية</span>
          <span className="text-xs sm:text-sm font-bold text-paper font-mono">
            {order.status === 'delivered'
              ? '0.00 كم'
              : `${ctrl.distanceRemainingKm.toFixed(2)} كم`}
          </span>
        </div>
        <div className="px-2">
          <span className="text-[13px] text-ink-muted block">الوقت المتوقع للوصول</span>
          <span className="text-xs sm:text-sm font-bold text-warning font-mono">
            {order.status === 'delivered' ? 'تم الوصول ✓' : `~ ${ctrl.estimatedMinutes} دقيقة`}
          </span>
        </div>
        <div className="px-2">
          <span className="text-[13px] text-ink-muted block">سرعة الكابتن الحالية</span>
          <span className="text-xs sm:text-sm font-bold text-sky-400 font-mono inline-flex items-center justify-center gap-1">
            <Gauge className="w-3.5 h-3.5" />
            {ctrl.courier.speedKmh} كم/س
          </span>
        </div>
      </div>

      <TrackerMapCanvas order={order} ctrl={ctrl} />

      {/* Courier details & quick call card */}
      <div className="p-4 sm:p-5 bg-ink/95 border-t border-sand flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-[14px] bg-gradient-to-tr from-warning to-orange-600 text-white flex items-center justify-center font-bold text-lg">
            <Bike className="w-6 h-6" />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center flex-wrap gap-2">
              <h4 className="text-sm font-bold text-white">{ctrl.courier.name}</h4>
              <span className="text-[13px] text-paper font-bold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                مندوب أوردرك المعتمد
              </span>
              {ctrl.courier.isLiveGps && (
                <span className="text-[13px] text-warning font-bold inline-flex items-center gap-1">
                  · <Radio className="w-3 h-3 animate-pulse" /> بث GPS نشط
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted flex items-center flex-wrap gap-1.5">
              <span>{ctrl.courier.vehicle}</span>
              <span className="text-ink-muted">·</span>
              <span className="text-warning font-semibold inline-flex items-center gap-1">
                <Compass className="w-3.5 h-3.5" />
                {ctrl.courier.currentZone}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <a
            href={`https://www.google.com/maps?q=${ctrl.courier.latitude},${ctrl.courier.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2.5 bg-ink hover:bg-ink text-slate-200 font-bold text-xs rounded-[8px] flex items-center gap-1.5 border border-sand transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5 text-warning" />
            <span>فتح في Google Maps</span>
          </a>
          <a
            href={`tel:${ctrl.courier.phone}`}
            onClick={() => onCallCourier?.(ctrl.courier.phone)}
            className="px-4 py-2.5 bg-brand hover:bg-brand active:scale-95 text-white font-bold text-xs rounded-[8px] flex items-center gap-2 transition-all shadow-emerald-600/20"
          >
            <Phone className="w-4 h-4" />
            <span>اتصال بالكابتن</span>
          </a>
        </div>
      </div>
    </div>
  );
};
