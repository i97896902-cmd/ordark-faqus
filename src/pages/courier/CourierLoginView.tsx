import React, { useState } from 'react';
import { Bike, KeyRound, Mail, Phone, ArrowRight, AlertCircle } from 'lucide-react';

interface CourierLoginViewProps {
  signedInEmail?: string | null;
  googleAuthLoading: boolean;
  onLoginPhoneCode: (phone: string, code: string) => Promise<void>;
  onLoginGoogle: () => Promise<void>;
  onBackToHome: () => void;
}

export const CourierLoginView: React.FC<CourierLoginViewProps> = ({
  signedInEmail,
  googleAuthLoading,
  onLoginPhoneCode,
  onLoginGoogle,
  onBackToHome,
}) => {
  const [phone, setPhone] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await onLoginPhoneCode(phone, accessCode);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تأكد من رقم الموبايل وكود الدخول وحاول مرة أخرى'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 sm:my-10 bg-white rounded-[20px] p-6 sm:p-8 border border-[#E6EBE8] shadow-sm space-y-6">
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-[18px] bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center mx-auto">
          <Bike className="w-9 h-9" />
        </div>
        <h1 className="text-2xl font-extrabold text-[#17231E]">تسجيل دخول المندوب</h1>
        <p className="text-base text-[#5E6D66] leading-relaxed">
          اكتب رقم موبايلك وكود الدخول المسجلين من الإدارة عشان تبدأ تستلم الطلبات.
        </p>
      </div>

      {signedInEmail && (
        <div className="p-4 rounded-[14px] bg-[#FFF8EB] border border-[#F5DDA8] text-sm text-[#855A10] space-y-1">
          <div className="font-bold">الحساب الحالي غير مربوط بمندوب:</div>
          <div className="text-xs opacity-90 break-all">{signedInEmail}</div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-[14px] bg-[#FDF2F2] border border-[#F5C6C6] text-[#B91C1C] text-base font-bold flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="courier-login-phone"
            className="block text-base font-bold text-[#17231E]"
          >
            رقم الموبايل
          </label>
          <div className="relative">
            <Phone className="w-5 h-5 text-[#6C7C74] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="courier-login-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="٠١٠١٢٣٤٥٦٧٨"
              className="w-full pr-12 pl-4 py-3.5 text-base font-bold rounded-[14px] border-2 border-[#DCE3DF] bg-[#F8FAF9] text-[#17231E] focus:outline-none focus:border-[#0B6B4C] focus:bg-white transition-colors"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="courier-login-code"
            className="block text-base font-bold text-[#17231E]"
          >
            كود الدخول
          </label>
          <div className="relative">
            <KeyRound className="w-5 h-5 text-[#6C7C74] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="courier-login-code"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={accessCode}
              onChange={(e) => {
                setAccessCode(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="••••"
              className="w-full pr-12 pl-4 py-3.5 text-lg font-extrabold tracking-[0.25em] text-center rounded-[14px] border-2 border-[#DCE3DF] bg-[#F8FAF9] text-[#17231E] focus:outline-none focus:border-[#0B6B4C] focus:bg-white transition-colors"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[54px] px-6 py-3.5 rounded-[14px] bg-[#0B6B4C] hover:bg-[#09563D] disabled:opacity-60 text-white text-lg font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
        >
          <span>{submitting ? 'جاري التحقق والدخول...' : 'دخول لحساب المندوب'}</span>
        </button>
      </form>

      <div className="pt-3 border-t border-[#E6EBE8] flex flex-col gap-2.5 text-center">
        <button
          type="button"
          disabled={googleAuthLoading}
          onClick={onLoginGoogle}
          className="w-full py-2.5 px-4 rounded-[12px] text-sm font-bold text-[#0B6B4C] hover:bg-[#F2F7F4] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Mail className="w-4 h-4" />
          <span>
            {googleAuthLoading
              ? 'جاري الاتصال بحساب جوجل...'
              : 'أو الدخول بحساب جوجل المرتبط بالإدارة'}
          </span>
        </button>

        <button
          type="button"
          onClick={onBackToHome}
          className="w-full py-2 px-4 text-sm font-bold text-[#5E6D66] hover:text-[#17231E] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>الرجوع لصفحة الطلبات</span>
        </button>
      </div>
    </div>
  );
};
