import React, { useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';

export function useAuthModalController(onClose: () => void) {
  const {
    currentUser,
    userProfile,
    isAdmin,
    matchedCourier,
    loginWithGoogle,
    loginWithEmail,
    sendPhoneOtp,
    confirmPhoneOtp,
    resetPassword,
    updateProfileDetails,
    logout,
  } = useAuth();

  const [authTab, setAuthTab] = useState<'email' | 'phone'>('email');
  const [isRegister, setIsRegister] = useState(false);

  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState(userProfile?.phoneNumber || '');
  const [email, setEmail] = useState(userProfile?.email || '');
  const [password, setPassword] = useState('');

  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(
    null
  );
  const [otpCode, setOtpCode] = useState('');

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const currentDomain =
        typeof window !== 'undefined' ? window.location.hostname : 'ordark-faqus.vercel.app';
      if (msg.includes('auth/unauthorized-domain')) {
        setErrorMsg(
          `يجب إضافة النطاق (${currentDomain}) داخل Firebase Console ← Authentication ← Settings ← Authorized domains لتفعيل الدخول عبر جوجل على هذا الرابط.`
        );
      } else if (
        !msg.includes('popup-closed-by-user') &&
        !msg.includes('cancelled-popup-request')
      ) {
        setErrorMsg('تعذر تسجيل الدخول عبر جوجل، يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (Date.now() < lockoutUntil) {
      const remainingSec = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setErrorMsg(
        `تنبيه أمني: تم إيقاف محاولات الدخول مؤقتاً بسبب تكرار المحاولات الفاشلة. يرجى الانتظار ${remainingSec} ثانية.`
      );
      return;
    }

    if (!email.trim() || !password.trim()) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني وكلمة المرور');
      return;
    }
    if (isRegister && password.length < 8) {
      setErrorMsg('كلمة المرور يجب ألا تقل عن 8 أحرف لحماية حسابك');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(
        email,
        password,
        displayName.trim() || undefined,
        phoneNumber.trim() || undefined,
        isRegister
      );
      setFailedAttempts(0);
      setLockoutUntil(0);
      onClose();
    } catch (err: unknown) {
      const nextFailures = failedAttempts + 1;
      setFailedAttempts(nextFailures);
      if (nextFailures >= 5) {
        setLockoutUntil(Date.now() + 60_000);
        setErrorMsg(
          'تنبيه أمني: تم رصد 5 محاولات دخول فاشلة متتالية. تم إيقاف المحاولات لمدة 60 ثانية.'
        );
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
          setErrorMsg('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        } else if (msg.includes('auth/too-many-requests')) {
          setErrorMsg('محاولات كثيرة جداً، تم إيقاف الدخول مؤقتاً لحماية الحساب');
        } else if (msg.includes('auth/email-already-in-use')) {
          setErrorMsg('هذا البريد الإلكتروني مسجل بالفعل، اختر تسجيل الدخول');
        } else {
          setErrorMsg('تعذر إتمام العملية، تأكد من اتصال الإنترنت وصحة البيانات');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setErrorMsg('يرجى كتابة بريدك الإلكتروني أولاً لإرسال رابط استعادة كلمة المرور');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email);
      setSuccessMsg(
        'تم إرسال رابط استعادة كلمة المرور (صالح لمرة واحدة ولمدة محدودة) إلى بريدك الإلكتروني.'
      );
    } catch {
      setErrorMsg('تعذر إرسال رابط الاستعادة، تأكد من صحة البريد الإلكتروني.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const digits = phoneNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      setErrorMsg('يرجى إدخال رقم موبايل مصري صحيح مكون من 11 رقم');
      return;
    }

    setSubmitting(true);
    try {
      const result = await sendPhoneOtp(phoneNumber, 'recaptcha-container');
      setConfirmationResult(result);
      setSuccessMsg('تم إرسال كود التحقق برسالة نصية');
    } catch {
      setErrorMsg('تعذر إرسال رمز التحقق SMS، يرجى استخدام البريد الإلكتروني أو جوجل');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setErrorMsg(null);

    if (otpCode.trim().length < 6) {
      setErrorMsg('يرجى إدخال رمز التحقق المكون من 6 أرقام');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPhoneOtp(confirmationResult, otpCode, displayName);
      onClose();
    } catch {
      setErrorMsg('رمز التحقق غير صحيح أو منتهي الصلاحية');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await updateProfileDetails({
        displayName: displayName.trim() || userProfile?.displayName || 'عميل أوردرك',
        phoneNumber: phoneNumber.trim() || userProfile?.phoneNumber || '',
      });
      setSuccessMsg('تم حفظ بيانات التواصل');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 600);
    } catch {
      setErrorMsg('تعذر تحديث البيانات حالياً');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    currentUser,
    userProfile,
    isAdmin,
    matchedCourier,
    logout,
    authTab,
    setAuthTab,
    isRegister,
    setIsRegister,
    displayName,
    setDisplayName,
    phoneNumber,
    setPhoneNumber,
    email,
    setEmail,
    password,
    setPassword,
    confirmationResult,
    otpCode,
    setOtpCode,
    submitting,
    errorMsg,
    setErrorMsg,
    successMsg,
    setSuccessMsg,
    handleGoogleLogin,
    handleEmailAuth,
    handlePasswordReset,
    handleSendOtp,
    handleVerifyOtp,
    handleUpdateContact,
  };
}
