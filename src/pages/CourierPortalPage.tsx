import React from 'react';
import { Bike, Mail } from 'lucide-react';
import { useCourierPortal } from './courier/useCourierPortal';
import { CourierHeroAndNav } from './courier/CourierHeroAndNav';
import { CourierGpsAndMapPanel } from './courier/CourierGpsAndMapPanel';
import { CourierOrdersSection } from './courier/CourierOrdersSection';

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

  if (!portal.isAdmin && !portal.matchedCourier && !initialCourierId) {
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
      <div className="p-8 text-center text-ink-muted font-bold">
        جاري تحميل بيانات الكابتن...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24">
      <CourierHeroAndNav
        activeCourier={portal.activeCourier}
        couriers={portal.couriers}
        matchedCourier={portal.matchedCourier}
        isAdmin={portal.isAdmin}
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
