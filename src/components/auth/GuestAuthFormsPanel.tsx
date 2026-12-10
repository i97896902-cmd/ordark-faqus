import React from 'react';
import { Phone, User, Mail, Lock } from 'lucide-react';
import { useAuthModalController } from './useAuthModalController';
import { useInputFocusScroll } from '../../hooks/useVisualViewport';

interface GuestAuthFormsPanelProps {
  ctrl: ReturnType<typeof useAuthModalController>;
}

export const GuestAuthFormsPanel: React.FC<GuestAuthFormsPanelProps> = ({ ctrl }) => {
  const handleInputFocus = useInputFocusScroll();
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={ctrl.handleGoogleLogin}
        disabled={ctrl.submitting}
        className="w-full min-h-[44px] px-4 bg-white border border-sand text-ink font-semibold text-[15px] rounded-[8px] flex items-center justify-center gap-2.5 active:bg-paper"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span>المتابعة بحساب Google</span>
      </button>

      <div className="grid grid-cols-1 gap-2 p-1 bg-white border border-sand rounded-[8px]">
        <button
          type="button"
          onClick={() => {
            ctrl.setAuthTab('email');
            ctrl.setErrorMsg(null);
          }}
          className={`min-h-[44px] rounded-[8px] text-[13px] font-semibold transition-colors ${
            ctrl.authTab === 'email'
              ? 'bg-brand text-white'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          البريد الإلكتروني
        </button>
      </div>

      {ctrl.authTab === 'email' ? (
        <form onSubmit={ctrl.handleEmailAuth} className="space-y-3">
          {ctrl.isRegister && (
            <>
              <div>
                <label
                  htmlFor="auth-register-name"
                  className="text-[13px] font-medium text-ink block mb-1"
                >
                  الاسم الكامل
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-register-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={ctrl.displayName}
                    onChange={(e) => ctrl.setDisplayName(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="أحمد محمد"
                    className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink focus:outline-none focus:border-brand scroll-mb-24"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="auth-register-phone"
                  className="text-[13px] font-medium text-ink block mb-1"
                >
                  رقم الموبايل للتوصيل
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-register-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    required
                    value={ctrl.phoneNumber}
                    onChange={(e) => ctrl.setPhoneNumber(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="01012345678"
                    className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink text-end font-mono focus:outline-none focus:border-brand scroll-mb-24"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="auth-email-input"
              className="text-[13px] font-medium text-ink block mb-1"
            >
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                dir="ltr"
                required
                aria-describedby={ctrl.errorMsg ? 'auth-error-message' : undefined}
                value={ctrl.email}
                onChange={(e) => ctrl.setEmail(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="name@example.com"
                className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink text-end focus:outline-none focus:border-brand scroll-mb-24"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password-input"
              className="text-[13px] font-medium text-ink block mb-1"
            >
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password-input"
                type="password"
                autoComplete={ctrl.isRegister ? 'new-password' : 'current-password'}
                required
                aria-describedby={ctrl.errorMsg ? 'auth-error-message' : undefined}
                value={ctrl.password}
                onChange={(e) => ctrl.setPassword(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="••••••••"
                className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink focus:outline-none focus:border-brand scroll-mb-24"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={ctrl.submitting}
            className="w-full min-h-[44px] bg-brand text-white font-semibold text-[15px] rounded-[8px] disabled:opacity-50"
          >
            {ctrl.submitting
              ? 'جارٍ التحقق...'
              : ctrl.isRegister
              ? 'إنشاء حساب جديد'
              : 'تسجيل الدخول'}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                ctrl.setIsRegister((prev) => !prev);
                ctrl.setErrorMsg(null);
                ctrl.setSuccessMsg(null);
              }}
              className="text-[13px] font-semibold text-brand underline underline-offset-4 min-h-[44px] px-2 cursor-pointer"
            >
              {ctrl.isRegister
                ? 'لديك حساب بالفعل؟ سجّل دخولك'
                : 'ليس لديك حساب؟ أنشئ حساباً جديداً'}
            </button>

            {!ctrl.isRegister && (
              <button
                type="button"
                onClick={ctrl.handlePasswordReset}
                disabled={ctrl.submitting}
                className="text-[13px] font-semibold text-ink-soft hover:text-brand underline underline-offset-4 min-h-[44px] px-2 cursor-pointer"
              >
                نسيت كلمة المرور؟
              </button>
            )}
          </div>
        </form>
      ) : !ctrl.confirmationResult ? (
        <form onSubmit={ctrl.handleSendOtp} className="space-y-3">
          <div>
            <label
              htmlFor="otp-name-input"
              className="text-[13px] font-medium text-ink block mb-1"
            >
              الاسم الكامل
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                id="otp-name-input"
                type="text"
                autoComplete="name"
                required
                value={ctrl.displayName}
                onChange={(e) => ctrl.setDisplayName(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="أحمد محمد"
                className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink focus:outline-none focus:border-brand scroll-mb-24"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="otp-phone-input"
              className="text-[13px] font-medium text-ink block mb-1"
            >
              رقم الموبايل (مصر)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                id="otp-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                required
                aria-describedby={ctrl.errorMsg ? 'auth-error-message' : undefined}
                value={ctrl.phoneNumber}
                onChange={(e) => ctrl.setPhoneNumber(e.target.value)}
                onFocus={handleInputFocus}
                placeholder="01012345678"
                className="w-full ps-9 pe-3 min-h-[44px] text-[16px] bg-white rounded-[8px] border border-sand text-ink text-end font-mono focus:outline-none focus:border-brand scroll-mb-24"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={ctrl.submitting}
            className="w-full min-h-[44px] bg-brand text-white font-semibold text-[15px] rounded-[8px] disabled:opacity-50"
          >
            {ctrl.submitting ? 'جارٍ الإرسال...' : 'إرسال كود التحقق SMS'}
          </button>
        </form>
      ) : (
        <form onSubmit={ctrl.handleVerifyOtp} className="space-y-3">
          <div>
            <label
              htmlFor="otp-code-input"
              className="text-[13px] font-medium text-ink block mb-1"
            >
              كود التحقق المكون من 6 أرقام
            </label>
            <input
              id="otp-code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              required
              value={ctrl.otpCode}
              onChange={(e) => ctrl.setOtpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-full px-4 min-h-[44px] text-[20px] tracking-widest bg-white rounded-[8px] border border-sand text-ink text-center font-mono focus:outline-none focus:border-brand"
            />
          </div>
          <button
            type="submit"
            disabled={ctrl.submitting}
            className="w-full min-h-[44px] bg-brand text-white font-semibold text-[15px] rounded-[8px] disabled:opacity-50"
          >
            {ctrl.submitting ? 'جارٍ التأكيد...' : 'تأكيد الدخول'}
          </button>
        </form>
      )}
    </div>
  );
};
