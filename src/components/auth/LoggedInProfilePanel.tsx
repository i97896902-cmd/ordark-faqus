import React from 'react';
import {
  Phone,
  User,
  LogOut,
  ShieldCheck,
  Bike,
} from 'lucide-react';
import { DeliveryCourier, UserProfile } from '../../types';

interface LoggedInProfilePanelProps {
  userProfile: UserProfile;
  isAdmin: boolean;
  matchedCourier: DeliveryCourier | null;
  displayName: string;
  setDisplayName: (val: string) => void;
  phoneNumber: string;
  setPhoneNumber: (val: string) => void;
  submitting: boolean;
  onUpdateContact: (e: React.FormEvent) => void;
  onLogout: () => Promise<void>;
  onClose: () => void;
  onNavigate?: (page: string) => void;
}

export const LoggedInProfilePanel: React.FC<LoggedInProfilePanelProps> = ({
  userProfile,
  isAdmin,
  matchedCourier,
  displayName,
  setDisplayName,
  phoneNumber,
  setPhoneNumber,
  submitting,
  onUpdateContact,
  onLogout,
  onClose,
  onNavigate,
}) => {
  return (
    <div className="space-y-4">
      <div className="p-4 bg-white rounded-[14px] border border-sand flex items-center gap-3">
        <div className="w-12 h-12 rounded-[8px] bg-brand text-white flex items-center justify-center font-bold text-[17px] shrink-0">
          {userProfile.displayName?.charAt(0) || 'أ'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[15px] font-bold text-ink truncate">
              {userProfile.displayName}
            </h3>
            {isAdmin && (
              <span className="px-2.5 py-0.5 text-[13px] font-semibold bg-warning-light text-warning rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                مشرف
              </span>
            )}
            {matchedCourier && (
              <span className="px-2.5 py-0.5 text-[13px] font-semibold bg-brand-light text-brand rounded-full flex items-center gap-1">
                <Bike className="w-3.5 h-3.5" />
                كابتن توصيل
              </span>
            )}
          </div>
          <p className="text-[13px] text-ink-muted truncate">
            {userProfile.email || userProfile.phoneNumber}
          </p>
        </div>
      </div>

      {(isAdmin || matchedCourier) && (
        <div className="grid grid-cols-1 gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onNavigate?.('admin_dashboard');
                onClose();
              }}
              className="w-full min-h-[44px] px-4 bg-brand-deep text-white font-semibold text-[15px] rounded-[8px] flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>فتح لوحة تحكم الإدارة</span>
            </button>
          )}
          {matchedCourier && (
            <button
              type="button"
              onClick={() => {
                onNavigate?.('courier_portal');
                onClose();
              }}
              className="w-full min-h-[44px] px-4 bg-brand text-white font-semibold text-[15px] rounded-[8px] flex items-center justify-center gap-2"
            >
              <Bike className="w-4 h-4" />
              <span>بوابة الكابتن ({matchedCourier.name})</span>
            </button>
          )}
        </div>
      )}

      <form onSubmit={onUpdateContact} className="space-y-3 pt-2 border-t border-sand">
        <div className="text-[15px] font-semibold text-ink">
          تحديث بيانات التواصل والتوصيل
        </div>
        <div>
          <label
            htmlFor="profile-display-name"
            className="text-[13px] font-medium text-ink-muted block mb-1"
          >
            الاسم الكامل
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              id="profile-display-name"
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="مثال: أحمد محمد"
              className="w-full ps-9 pe-3 min-h-[44px] text-[15px] bg-white rounded-[8px] border border-sand text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>
        <div>
          <label
            htmlFor="profile-phone-input"
            className="text-[13px] font-medium text-ink-muted block mb-1"
          >
            رقم الموبايل للتوصيل
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              id="profile-phone-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="01012345678"
              className="w-full ps-9 pe-3 min-h-[44px] text-[15px] bg-white rounded-[8px] border border-sand text-ink text-end font-mono focus:outline-none focus:border-brand"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[44px] bg-brand text-white font-semibold text-[15px] rounded-[8px] disabled:opacity-50"
          >
            {submitting ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
          </button>
          <button
            type="button"
            onClick={async () => {
              await onLogout();
              onClose();
            }}
            className="min-h-[44px] px-4 bg-hibiscus-light text-hibiscus font-semibold text-[15px] rounded-[8px] flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </form>
    </div>
  );
};
