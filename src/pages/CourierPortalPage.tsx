import React, { useState } from 'react';
import {
  Bell,
  Bike,
  ClipboardList,
  Home,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useCourierPortal, CourierTabKey } from './courier/useCourierPortal';
import { CourierLoginView } from './courier/CourierLoginView';
import { CourierAvailabilityHeader } from './courier/CourierAvailabilityHeader';
import { CourierHomeTab } from './courier/CourierHomeTab';
import { CourierOrderDetailsTab } from './courier/CourierOrderDetailsTab';
import { CourierEarningsTab } from './courier/CourierEarningsTab';
import { CourierProfileTab } from './courier/CourierProfileTab';

interface CourierPortalPageProps {
  initialCourierId?: string | null;
  onBackToHome: () => void;
  onNavigateToAdmin?: () => void;
  onOpenAuth?: () => void;
}

const REJECT_REASONS = [
  'بعيد عن موقعي الحالي',
  'معي طلب آخر دلوقتي',
  'المركبة فيها عطل مؤقت',
  'في فترة استراحة',
];

export const CourierPortalPage: React.FC<CourierPortalPageProps> = ({
  initialCourierId,
  onBackToHome,
  onNavigateToAdmin,
  onOpenAuth,
}) => {
  const portal = useCourierPortal(initialCourierId);
  const [selectedRejectReason, setSelectedRejectReason] = useState(REJECT_REASONS[0] || '');
  const [customRejectReason, setCustomRejectReason] = useState('');

  if (!portal.isAuthenticatedCourierOrAdmin) {
    return (
      <CourierLoginView
        signedInEmail={portal.currentUser?.email || portal.userProfile?.email}
        googleAuthLoading={portal.googleAuthLoading}
        onLoginPhoneCode={async (phone, code) => {
          await portal.handleLoginWithPhoneAndCode(phone, code);
        }}
        onLoginGoogle={async () => {
          portal.setGoogleAuthLoading(true);
          try {
            await portal.loginWithGoogle();
          } catch {
            onOpenAuth?.();
          } finally {
            portal.setGoogleAuthLoading(false);
          }
        }}
        onBackToHome={onBackToHome}
      />
    );
  }

  if (!portal.activeCourier) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white rounded-[18px] p-6 sm:p-8 border border-[#E6EBE8] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center mx-auto">
          <Bike className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-extrabold text-[#17231E]">مفيش مناديب مسجلين حالياً</h2>
        <p className="text-base text-[#5E6D66]">
          تقدر تضيف مندوب برقم الموبايل وكود الدخول من لوحة الإدارة.
        </p>
        {portal.isAdmin && onNavigateToAdmin ? (
          <button
            type="button"
            onClick={onNavigateToAdmin}
            className="w-full min-h-[52px] px-5 py-3 rounded-[14px] bg-[#0B6B4C] text-white text-base font-extrabold cursor-pointer"
          >
            الذهاب للوحة الإدارة
          </button>
        ) : (
          <button
            type="button"
            onClick={onBackToHome}
            className="w-full min-h-[52px] px-5 py-3 rounded-[14px] bg-[#0B6B4C] text-white text-base font-extrabold cursor-pointer"
          >
            الرجوع لصفحة الطلبات
          </button>
        )}
      </div>
    );
  }

  const tabs: Array<{ key: CourierTabKey; label: string; icon: React.ReactNode }> = [
    { key: 'home', label: 'الرئيسية', icon: <Home className="w-5 h-5" /> },
    { key: 'order_details', label: 'الطلب', icon: <ClipboardList className="w-5 h-5" /> },
    { key: 'earnings', label: 'الأرباح', icon: <Wallet className="w-5 h-5" /> },
    { key: 'profile', label: 'البروفايل', icon: <User className="w-5 h-5" /> },
  ];

  const finalRejectReason =
    customRejectReason.trim() || selectedRejectReason || 'غير متاح حالياً';

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-28">
      {/* Live New Order Notification Banner */}
      {portal.bannerAlert && !portal.isOffline && (
        <div className="bg-[#0B6B4C] text-white rounded-[16px] p-4 shadow-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-extrabold truncate">
                {portal.bannerAlert.kind === 'assigned'
                  ? 'تم توجيه طلب جديد ليك!'
                  : 'طلب جديد قريب منك الآن!'}
              </div>
              <div className="text-sm text-white/90 truncate">
                {portal.bannerAlert.storeName} • {portal.bannerAlert.total} ج.م
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (portal.bannerAlert?.kind === 'assigned') {
                  portal.setFocusedOrderId(portal.bannerAlert.id);
                  portal.setActiveTab('order_details');
                } else {
                  portal.setActiveTab('home');
                }
                portal.setBannerAlert(null);
              }}
              className="px-3.5 py-2 rounded-[10px] bg-white text-[#0B6B4C] text-sm font-extrabold cursor-pointer"
            >
              عرض
            </button>
            <button
              type="button"
              aria-label="إغلاق التنبيه"
              onClick={() => portal.setBannerAlert(null)}
              className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {portal.toastMessage && (
        <div className="p-3.5 rounded-[14px] bg-[#17231E] text-white text-sm font-bold text-center shadow-sm">
          {portal.toastMessage}
        </div>
      )}

      {/* Single-Screen Availability Header */}
      <CourierAvailabilityHeader
        activeCourier={portal.activeCourier}
        couriers={portal.couriers}
        canSelectOtherCouriers={portal.canViewAllCouriersLocations}
        onSelectCourier={(id) => portal.setSelectedCourierId(id)}
        onStatusChange={portal.handleStatusChange}
        onOpenAdmin={portal.isAdmin ? onNavigateToAdmin : undefined}
      />

      {/* Active Screen Content */}
      {portal.activeTab === 'home' && (
        <CourierHomeTab
          activeCourier={portal.activeCourier}
          isOffline={portal.isOffline}
          financialSummary={portal.financialSummary}
          currentOrder={portal.myActiveOrders[0] || null}
          availableOrders={portal.availableOrdersWithDistance}
          actionLoadingOrderId={portal.actionLoadingOrderId}
          onStartPickup={portal.handleAcceptOrder}
          onOpenOrderDetails={(orderId) => {
            portal.setFocusedOrderId(orderId);
            portal.setActiveTab('order_details');
          }}
          onAcceptAvailableOrder={portal.handleAcceptOrder}
          onRequestRejectOrder={(ord) => {
            setSelectedRejectReason(REJECT_REASONS[0] || '');
            setCustomRejectReason('');
            portal.setRejectModalOrder(ord);
          }}
        />
      )}

      {portal.activeTab === 'order_details' && (
        <CourierOrderDetailsTab
          activeCourier={portal.activeCourier}
          order={portal.focusedOrder}
          geofence={portal.activeOrderGeofence}
          pinValue={
            portal.focusedOrder ? portal.pinInputs[portal.focusedOrder.id] || '' : ''
          }
          pinError={
            portal.focusedOrder ? portal.pinErrors[portal.focusedOrder.id] : undefined
          }
          locatingOnce={portal.locatingOnce}
          gpsStatusMessage={portal.gpsStatusMessage}
          actionLoadingOrderId={portal.actionLoadingOrderId}
          onPinChange={(orderId, digits) => {
            portal.setPinInputs((prev) => ({ ...prev, [orderId]: digits }));
            if (portal.pinErrors[orderId]) {
              portal.setPinErrors((prev) => ({ ...prev, [orderId]: '' }));
            }
          }}
          onCaptureCurrentLocation={portal.handleCaptureCurrentLocationOnce}
          onStartPickup={portal.handleAcceptOrder}
          onCompleteOrder={portal.handleCompleteOrder}
          onBackToHome={() => portal.setActiveTab('home')}
        />
      )}

      {portal.activeTab === 'earnings' && (
        <CourierEarningsTab
          activeCourier={portal.activeCourier}
          financialSummary={portal.financialSummary}
          completedOrders={portal.myCompletedOrders}
          onSettleCash={portal.handleSettleCash}
        />
      )}

      {portal.activeTab === 'profile' && (
        <CourierProfileTab
          activeCourier={portal.activeCourier}
          isWatchingBrowserGps={portal.isWatchingBrowserGps}
          onToggleRealGps={portal.handleToggleRealGps}
          onSelectZone={portal.handleSelectFaqousZone}
          onUpdateProfile={portal.handleUpdateProfileAndSettings}
          onLogout={portal.handleLogoutCourier}
        />
      )}

      {/* Reject Order Modal */}
      {portal.rejectModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-[20px] p-6 space-y-4 shadow-xl">
            <h3 className="text-xl font-extrabold text-[#17231E]">
              سبب رفض الطلب {portal.rejectModalOrder.orderNumber}
            </h3>
            <p className="text-sm text-[#5E6D66]">
              سيتم تسجيل سبب الرفض في تاريخ الطلب وتوجيهه لمندوب آخر.
            </p>

            <div className="space-y-2">
              {REJECT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    setSelectedRejectReason(reason);
                    setCustomRejectReason('');
                  }}
                  className={`w-full text-right px-4 py-3 rounded-[12px] border text-base font-bold cursor-pointer ${
                    selectedRejectReason === reason && !customRejectReason
                      ? 'border-[#0B6B4C] bg-[#E8F5EF] text-[#0B6B4C]'
                      : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#17231E]'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={customRejectReason}
              onChange={(e) => setCustomRejectReason(e.target.value)}
              placeholder="أو اكتب سبب آخر..."
              className="w-full px-4 py-3 text-base rounded-[12px] border border-[#DCE3DF] bg-[#F8FAF9]"
            />

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={portal.actionLoadingOrderId === portal.rejectModalOrder.id}
                onClick={() =>
                  portal.rejectModalOrder &&
                  portal.handleConfirmRejectOrder(portal.rejectModalOrder, finalRejectReason)
                }
                className="flex-1 min-h-[48px] px-4 py-3 rounded-[12px] bg-[#B91C1C] text-white text-base font-extrabold cursor-pointer"
              >
                تأكيد الرفض
              </button>
              <button
                type="button"
                onClick={() => portal.setRejectModalOrder(null)}
                className="min-h-[48px] px-4 py-3 rounded-[12px] bg-[#F1F4F2] text-[#17231E] text-base font-bold cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Thumb Bottom Navigation Bar */}
      <nav
        aria-label="التنقل في حساب المندوب"
        className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E6EBE8] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-4 gap-1 px-2 py-1.5">
          {tabs.map((tab) => {
            const isActive = portal.activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => portal.setActiveTab(tab.key)}
                className={`min-h-[54px] rounded-[12px] flex flex-col items-center justify-center gap-1 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#E8F5EF] text-[#0B6B4C]'
                    : 'text-[#5E6D66] hover:bg-[#F8FAF9]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
