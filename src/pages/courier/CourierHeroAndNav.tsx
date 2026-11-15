import React from 'react';
import {
  Bike,
  MapPin,
  ShieldCheck,
  Radio,
  Award,
  DollarSign,
  Package,
  ArrowRight,
  Copy,
  Check,
  Lock,
  Eye,
  Crown,
} from 'lucide-react';
import { DeliveryCourier, CourierStatus, Order } from '../../types';

interface CourierHeroAndNavProps {
  activeCourier: DeliveryCourier;
  couriers: DeliveryCourier[];
  matchedCourier: DeliveryCourier | null;
  isAdmin: boolean;
  isCourierLeader: boolean;
  canViewAllCouriersLocations: boolean;
  isLockedToSingleCourier: boolean;
  previewLockedCourierMode: boolean;
  setPreviewLockedCourierMode: React.Dispatch<React.SetStateAction<boolean>>;
  copiedLink: boolean;
  myCompletedOrders: Order[];
  onBackToHome: () => void;
  onNavigateToAdmin?: () => void;
  onSelectCourier: (id: string) => void;
  onCopyLink: () => void;
  onStatusChange: (status: CourierStatus) => void;
}

export const CourierHeroAndNav: React.FC<CourierHeroAndNavProps> = ({
  activeCourier,
  couriers,
  matchedCourier,
  isAdmin,
  isCourierLeader,
  canViewAllCouriersLocations,
  isLockedToSingleCourier,
  previewLockedCourierMode,
  setPreviewLockedCourierMode,
  copiedLink,
  myCompletedOrders,
  onBackToHome,
  onNavigateToAdmin,
  onSelectCourier,
  onCopyLink,
  onStatusChange,
}) => {
  return (
    <>
      {/* Top Navigation & Individual Courier Header */}
      <div className="bg-white rounded-[14px] p-4 sm:p-5 border border-sand space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-muted hover:text-brand bg-paper hover:bg-brand-light px-3 py-2 rounded-[8px] border border-sand transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
              <span>تصفح التطبيق</span>
            </button>

            <div>
              <h1 className="text-base sm:text-lg font-bold text-ink flex items-center gap-2">
                <Bike className="w-5 h-5 text-brand" />
                <span>
                  {isLockedToSingleCourier
                    ? `صفحتي الخاصة كعامل توصيل — ${activeCourier.name}`
                    : isAdmin
                    ? 'بوابة وصفحات كباتن التوصيل (المدير)'
                    : 'بوابة قائد المندوبين — متابعة مواقع الكباتن'}
                </span>
              </h1>
              <p className="text-[13px] text-ink-muted">
                {isLockedToSingleCourier
                  ? 'أهلاً بك! هذه واجهتك الخاصة فقط لبث موقعك الجغرافي المباشر وإدارة طلباتك المسندة إليك (لا يظهر موقعك لأي طيار آخر)'
                  : 'اختر صفحة المندوب لمتابعة موقعه الجغرافي المباشر وإدارة مهام التوصيل'}
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {matchedCourier && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-brand-light text-brand border border-brand text-xs font-bold">
                {matchedCourier.isLeader ? (
                  <Crown className="w-3.5 h-3.5 text-warning" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-brand" />
                )}
                <span>{matchedCourier.isLeader ? 'حساب قائد المندوبين:' : 'حساب الكابتن المربوط:'}</span>
                <span className="font-mono font-bold text-brand" dir="ltr">
                  {matchedCourier.email}
                </span>
              </div>
            )}

            {canViewAllCouriersLocations && matchedCourier && (
              <button
                onClick={() => setPreviewLockedCourierMode((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-ink hover:bg-ink text-white text-xs font-bold transition-all"
              >
                <Eye className="w-3.5 h-3.5 text-paper" />
                <span>
                  {previewLockedCourierMode
                    ? isAdmin
                      ? 'إظهار كل الكباتن (وضع المشرف)'
                      : 'إظهار كل الكباتن (وضع القائد)'
                    : 'معاينة وضع الكابتن الفردي فقط'}
                </span>
              </button>
            )}

            <button
              onClick={onCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-brand-light hover:bg-brand-light text-brand border border-brand text-xs font-bold transition-all"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-brand" />
                  <span>تم نسخ رابط صفحة الكابتن!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>
                    نسخ الرابط المباشر لصفحة {activeCourier.name.split(' ')[1] || 'الكابتن'}
                  </span>
                </>
              )}
            </button>

            {isAdmin && onNavigateToAdmin && !previewLockedCourierMode && (
              <button
                onClick={onNavigateToAdmin}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-warning-light hover:bg-warning-light text-warning border border-sand text-xs font-bold transition-all"
              >
                <ShieldCheck className="w-4 h-4 text-warning" />
                <span>رادار الإدارة</span>
              </button>
            )}
          </div>
        </div>

        {/* Individual Courier Selector Tabs — ONLY shown to Admins and Courier Leaders */}
        {!isLockedToSingleCourier && canViewAllCouriersLocations && (
          <div className="pt-2 border-t border-sand">
            <span className="text-[13px] font-bold text-ink-muted block mb-2">
              {isAdmin
                ? `التنقل السريع بين صفحات الكباتن (خاص بالمدير والقائد فقط — ${couriers.length} مندوب):`
                : isCourierLeader
                ? `متابعة مواقع وحالات المناديب (خاص بقائد المندوبين — ${couriers.length} مندوب):`
                : ''}
            </span>
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
              {couriers.map((c) => {
                const isSelected = c.id === activeCourier.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelectCourier(c.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[14px] border text-start transition-all shrink-0 ${
                      isSelected
                        ? 'bg-ink text-white border-slate-900 scale-[1.01]'
                        : 'bg-paper hover:bg-paper text-ink border-sand'
                    }`}
                  >
                    <div className="relative">
                      <div
                        className={`w-8 h-8 rounded-[8px] flex items-center justify-center font-bold text-xs ${
                          isSelected
                            ? 'bg-brand text-white'
                            : 'bg-white text-ink border border-sand'
                        }`}
                      >
                        <Bike className="w-4 h-4" />
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -start-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                          c.status === 'available'
                            ? 'bg-brand'
                            : c.status === 'busy'
                            ? 'bg-warning'
                            : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <span>{c.name}</span>
                        {c.isLeader && (
                          <Crown className="w-3.5 h-3.5 text-warning shrink-0" />
                        )}
                        <span
                          className={`text-[13px] font-mono px-1.5 py-0.2 rounded ${
                            isSelected ? 'bg-white/15 text-warning' : 'bg-paper text-ink-muted'
                          }`}
                        >
                          {c.code}
                        </span>
                      </div>
                      <div className="text-[13px] truncate max-w-[160px] text-ink-muted">
                        {c.currentZone}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Courier Hero Profile & Status Card */}
      <div className="bg-gradient-to-l from-paper via-slate-900 to-brand rounded-[14px] p-5 sm:p-7 text-white border border-sand space-y-5">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-[14px] bg-gradient-to-tr from-brand-deep to-brand-deep text-ink flex items-center justify-center font-bold text-2xl">
                <Bike className="w-9 h-9 text-white" />
              </div>
              {activeCourier.isLiveGpsActive && (
                <span className="absolute -top-1.5 -start-1.5 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-brand border-2 border-slate-900"></span>
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-warning-light text-warning border border-sand text-[13px] font-mono font-bold">
                  {activeCourier.code}
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-white">{activeCourier.name}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-brand/20 text-paper border border-brand text-[13px] font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  كابتن معتمد
                </span>
              </div>

              <p className="text-xs text-ink-muted flex items-center flex-wrap gap-2">
                <span>{activeCourier.vehicleDescription}</span>
                {activeCourier.plateNumber && (
                  <>
                    <span className="text-ink-muted">•</span>
                    <span className="px-2 py-0.5 rounded bg-ink text-warning font-mono text-[13px]">
                      لوحة: {activeCourier.plateNumber}
                    </span>
                  </>
                )}
                <span className="text-ink-muted">•</span>
                <span className="font-mono text-paper">{activeCourier.phone}</span>
              </p>

              <div className="flex items-center gap-2 text-xs text-warning font-bold pt-0.5">
                <MapPin className="w-4 h-4 shrink-0 text-warning" />
                <span>الموقع المسجل حالياً لدى الإدارة: {activeCourier.currentZone}</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 w-full sm:w-auto">
            <span className="text-[13px] text-ink-muted font-bold block">
              حالة التواجد والعمل الآن:
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-ink/80 p-1.5 rounded-[14px] border border-sand">
              <button
                onClick={() => onStatusChange('available')}
                className={`px-3 py-2 rounded-[8px] text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeCourier.status === 'available'
                    ? 'bg-brand text-white'
                    : 'text-ink-muted hover:text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-300" />
                <span>متاح</span>
              </button>
              <button
                onClick={() => onStatusChange('busy')}
                className={`px-3 py-2 rounded-[8px] text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeCourier.status === 'busy'
                    ? 'bg-warning text-ink'
                    : 'text-ink-muted hover:text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-900" />
                <span>في مهمة</span>
              </button>
              <button
                onClick={() => onStatusChange('offline')}
                className={`px-3 py-2 rounded-[8px] text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeCourier.status === 'offline'
                    ? 'bg-hibiscus text-white'
                    : 'text-ink-muted hover:text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-hibiscus-light" />
                <span>استراحة</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Performance Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-sand">
          <div className="bg-ink/60 border border-sand rounded-[14px] p-3">
            <div className="text-[13px] text-ink-muted flex items-center gap-1">
              <Package className="w-3.5 h-3.5 text-paper" />
              <span>إجمالي التوصيلات الناجحة</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
              {activeCourier.completedDeliveriesCount + myCompletedOrders.length} طلب
            </div>
          </div>

          <div className="bg-ink/60 border border-sand rounded-[14px] p-3">
            <div className="text-[13px] text-ink-muted flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-warning" />
              <span>أرباح التوصيل المحققة</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-warning mt-1 tabular-nums">
              {activeCourier.totalEarnings} ج.م
            </div>
          </div>

          <div className="bg-ink/60 border border-sand rounded-[14px] p-3">
            <div className="text-[13px] text-ink-muted flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-sky-400" />
              <span>تقييم الكابتن</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
              {activeCourier.rating} ★
            </div>
          </div>

          <div className="bg-ink/60 border border-sand rounded-[14px] p-3">
            <div className="text-[13px] text-ink-muted flex items-center gap-1">
              <Radio className="w-3.5 h-3.5 text-paper" />
              <span>حالة بث GPS للإدارة</span>
            </div>
            <div className="text-xs font-bold text-paper mt-1.5 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>
                {activeCourier.isLiveGpsActive ? 'متصل بالرادار لحظياً' : 'بانتظار التفعيل'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
