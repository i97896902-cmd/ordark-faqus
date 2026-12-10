import React from 'react';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { useAuthModalController } from './auth/useAuthModalController';
import { LoggedInProfilePanel } from './auth/LoggedInProfilePanel';
import { GuestAuthFormsPanel } from './auth/GuestAuthFormsPanel';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (page: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
}) => {
  const dialogRef = useDialogAccessibility(isOpen, onClose);
  const { viewportHeight } = useVisualViewport(isOpen);
  const ctrl = useAuthModalController(onClose);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/60 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        tabIndex={-1}
        style={{ maxHeight: `${Math.max(300, Math.round(viewportHeight - 16))}px` }}
        className="relative w-full sm:max-w-md bg-paper rounded-t-[14px] sm:rounded-[14px] border border-sand flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 bg-brand-deep text-white flex items-center justify-between border-b border-sand">
          <div>
            <h2 id="auth-modal-title" className="text-[20px] font-bold">
              {ctrl.currentUser ? 'إعدادات الحساب' : 'تسجيل الدخول إلى أوردرك'}
            </h2>
            <p className="text-[13px] text-paper/80 mt-1">
              {ctrl.currentUser
                ? 'بيانات حسابك الموثق للتوصيل في فاقوس'
                : 'سجّل دخولك لطلب وتتبّع أوردرك خطوة بخطوة'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الحساب"
            className="min-w-[44px] min-h-[44px] rounded-[8px] bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 pb-10 space-y-4 overflow-y-auto">
          <div id="recaptcha-container" />

          {ctrl.errorMsg && (
            <div
              id="auth-error-message"
              role="alert"
              aria-live="assertive"
              className="p-3.5 bg-hibiscus-light border border-hibiscus/30 rounded-[8px] flex items-start gap-2.5 text-[13px] text-hibiscus"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-1" />
              <span>{ctrl.errorMsg}</span>
            </div>
          )}

          {ctrl.successMsg && (
            <div
              role="status"
              aria-live="polite"
              className="p-3.5 bg-brand-light border border-brand/30 rounded-[8px] flex items-center gap-2.5 text-[13px] text-brand font-semibold"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{ctrl.successMsg}</span>
            </div>
          )}

          {ctrl.currentUser && ctrl.userProfile ? (
            <LoggedInProfilePanel
              userProfile={ctrl.userProfile}
              isAdmin={ctrl.isAdmin}
              matchedCourier={ctrl.matchedCourier}
              displayName={ctrl.displayName}
              setDisplayName={ctrl.setDisplayName}
              phoneNumber={ctrl.phoneNumber}
              setPhoneNumber={ctrl.setPhoneNumber}
              submitting={ctrl.submitting}
              onUpdateContact={ctrl.handleUpdateContact}
              onLogout={ctrl.logout}
              onClose={onClose}
              onNavigate={onNavigate}
            />
          ) : (
            <GuestAuthFormsPanel ctrl={ctrl} />
          )}
        </div>
      </div>
    </div>
  );
};
