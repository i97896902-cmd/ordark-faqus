import React, { useState } from 'react';
import { Bike, Mail, Radio, Crown, Lock } from 'lucide-react';
import { useCourierPortal } from './courier/useCourierPortal';
import { CourierHeroAndNav } from './courier/CourierHeroAndNav';
import { CourierGpsAndMapPanel } from './courier/CourierGpsAndMapPanel';
import { CourierOrdersSection } from './courier/CourierOrdersSection';
import { AdminCourierRadarTab } from '../components/AdminCourierRadarTab';

interface CourierPortalPageProps {
  initialCourierId?: string | null;
  onBackToHome: () => void;
  onNavigateToAdmin?: () => void;
  onOpenAuth?: () => void;
}

export const CourierPortalPage: React.FC<CourierPortalPageProps> = ({
  initialCourierId,
  onBackToHome,
  onNavigateToAdmin,
  onOpenAuth,
}) => {
  const portal = useCourierPortal(initialCourierId);
  const [showLeaderFleetRadar, setShowLeaderFleetRadar] = useState(false);

  if (!portal.isAdmin && !portal.matchedCourier) {
    const signedInEmail = portal.currentUser?.email || portal.userProfile?.email;
    return (
      <div className="max-w-xl mx-auto my-8 bg-white rounded-[14px] p-6 sm:p-8 border border-sand text-center space-y-5">
        <div className="w-16 h-16 rounded-[14px] bg-brand-light text-brand flex items-center justify-center mx-auto shadow-inner">
          <Bike className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg sm:text-xl font-bold text-ink">
            بوابة كباتن التوصيل المعتمدين — أوردرك فاقوس
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            قم بتسجيل الدخول باستخدام <strong>بريد Google الإلكتروني</strong> الذي قامت الإدارة بتسجيله لك ليتم فتح صفحة الكابتن الخاصة بك فقط وتفعيل تتبع GPS واستلام الطلبات.
          </p>
        </div>

        {signedInEmail && (
          <div className="p-3.5 rounded-[14px] bg-warning-light border border-sand text-xs text-warning space-y-1">
            <div className="font-bold">
              أنت مسجل الدخول حالياً بالحساب:{' '}
              <span className="font-mono" dir="ltr">
                {signedInEmail}
              </span>
            </div>
            <div className="text-[13px] text-warning">
              هذا الإيميل غير مربوط بصفحة مندوب حالياً. تواصل مع الإدارة لربط إيميلك أو سجل الدخول بحساب Google المخصص للكابتن.
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            disabled={portal.googleAuthLoading}
            onClick={async () => {
              portal.setGoogleAuthLoading(true);
              try {
                await portal.loginWithGoogle();
              } catch {
                onOpenAuth?.();
              } finally {
                portal.setGoogleAuthLoading(false);
              }
            }}
            className="w-full sm:w-auto px-6 py-3 rounded-[14px] bg-brand hover:bg-brand text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all"
          >
            <Mail className="w-4 h-4" />
            <span>
              {portal.googleAuthLoading
                ? 'جاري التحقق من حساب Google...'
                : 'تسجيل الدخول بحساب Google للكابتن'}
            </span>
          </button>

          <button
            onClick={onBackToHome}
            className="w-full sm:w-auto px-5 py-3 rounded-[14px] bg-paper hover:bg-paper text-ink text-xs sm:text-sm font-bold transition-all"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  if (!portal.activeCourier) {
    return (
      <div className="max-w-xl mx-auto my-8 bg-white rounded-[14px] p-6 sm:p-8 border border-sand text-center space-y-4">
        <div className="w-14 h-14 rounded-[14px] bg-brand-light text-brand flex items-center justify-center mx-auto">
          <Bike className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-ink">
          لا يوجد مناديب مسجلين حالياً
        </h2>
        <p className="text-xs sm:text-sm text-ink-muted">
          قم بإضافة إيميل المندوب من لوحة الإدارة (قسم المناديب) ليتم التعرف عليه تلقائياً عند تسجيل الدخول بحساب Google.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          {portal.isAdmin && onNavigateToAdmin && (
            <button
              onClick={onNavigateToAdmin}
              className="px-5 py-2.5 rounded-[10px] bg-brand text-white text-xs sm:text-sm font-bold"
            >
              الذهاب للوحة الإدارة لإضافة مندوب
            </button>
          )}
          <button
            onClick={onBackToHome}
            className="px-5 py-2.5 rounded-[10px] bg-paper text-ink text-xs sm:text-sm font-bold border border-sand"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24">
      {/* Privacy & Leader Radar Bar */}
      {portal.canViewAllCouriersLocations && !portal.isLockedToSingleCourier ? (
        <div className="bg-white rounded-[14px] p-4 border border-brand flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-warning-light text-warning flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-ink flex items-center gap-2">
                <span>
                  {portal.isAdmin
                    ? 'صلاحية المدير: يمكنك متابعة مواقع جميع المندوبين'
                    : 'صلاحية قائد المندوبين: يمكنك متابعة مواقع جميع الكباتن لحظياً'}
                </span>
              </div>
              <p className="text-[12px] text-ink-muted">
                الطيارون العاديون معزولون تماماً ولا يمكن لأي طيار معرفة مكان طيار آخر — فقط المدير والقائد.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowLeaderFleetRadar((prev) => !prev)}
            className={`px-4 py-2 rounded-[10px] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              showLeaderFleetRadar
                ? 'bg-ink text-white'
                : 'bg-brand text-white hover:bg-brand-deep'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>
              {showLeaderFleetRadar
                ? 'إخفاء رادار مواقع المندوبين'
                : `فتح رادار مواقع كل المندوبين (${portal.couriers.length})`}
            </span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-[14px] p-3.5 border border-sand flex items-center gap-2.5 text-xs text-ink-muted">
          <Lock className="w-4 h-4 text-brand shrink-0" />
          <span>
            <strong>خصوصية موقعك محمية:</strong> لا يمكن لأي طيار آخر رؤية أو معرفة موقعك الجغرافي — يظهر موقعك فقط للمدير ولقائد المندوبين.
          </span>
        </div>
      )}

      {showLeaderFleetRadar &&
        portal.canViewAllCouriersLocations &&
        !portal.isLockedToSingleCourier && (
          <AdminCourierRadarTab
            couriers={portal.couriers}
            orders={portal.orders}
            onOpenCourierPortal={(courierId) => {
              portal.setSelectedCourierId(courierId);
              setShowLeaderFleetRadar(false);
            }}
          />
        )}

      <CourierHeroAndNav
        activeCourier={portal.activeCourier}
        couriers={portal.couriers}
        matchedCourier={portal.matchedCourier}
        isAdmin={portal.isAdmin}
        isCourierLeader={portal.isCourierLeader}
        canViewAllCouriersLocations={portal.canViewAllCouriersLocations}
        isLockedToSingleCourier={portal.isLockedToSingleCourier}
        previewLockedCourierMode={portal.previewLockedCourierMode}
        setPreviewLockedCourierMode={portal.setPreviewLockedCourierMode}
        copiedLink={portal.copiedLink}
        myCompletedOrders={portal.myCompletedOrders}
        onBackToHome={onBackToHome}
        onNavigateToAdmin={onNavigateToAdmin}
        onSelectCourier={(id) => {
          portal.setSelectedCourierId(id);
          portal.setIsSimulatingMovement(false);
          portal.setGpsStatusMessage(null);
        }}
        onCopyLink={portal.handleCopyCourierPageLink}
        onStatusChange={portal.handleStatusChange}
      />

      <CourierGpsAndMapPanel
        activeCourier={portal.activeCourier}
        myActiveOrders={portal.myActiveOrders}
        isWatchingBrowserGps={portal.isWatchingBrowserGps}
        isSimulatingMovement={portal.isSimulatingMovement}
        setIsSimulatingMovement={portal.setIsSimulatingMovement}
        gpsStatusMessage={portal.gpsStatusMessage}
        setGpsStatusMessage={portal.setGpsStatusMessage}
        onToggleRealGps={portal.handleToggleRealGps}
        onSelectFaqousZone={portal.handleSelectFaqousZone}
      />

      <CourierOrdersSection
        activeCourier={portal.activeCourier}
        myActiveOrders={portal.myActiveOrders}
        availableOrdersToClaim={portal.availableOrdersToClaim}
        actionLoadingOrderId={portal.actionLoadingOrderId}
        setActionLoadingOrderId={portal.setActionLoadingOrderId}
        setOrders={portal.setOrders}
        pinInputs={portal.pinInputs}
        setPinInputs={portal.setPinInputs}
        pinErrors={portal.pinErrors}
        setPinErrors={portal.setPinErrors}
      />
    </div>
  );
};
