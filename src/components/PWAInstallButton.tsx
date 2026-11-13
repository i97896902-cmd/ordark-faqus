import React, { useState } from 'react';
import { Download, Share2, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { recordAppInstall } from '../services/adminService';

export const PWAInstallButton: React.FC<{ variant?: 'navbar' | 'banner' }> = ({
  variant = 'navbar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already installed or running as standalone, don't show
  if (isInstalled) {
    return null;
  }

  // 1. Android / Chrome / Edge flow with native install prompt
  if (isInstallable) {
    if (variant === 'banner') {
      return (
        <div className="bg-gradient-to-r from-brand-deep to-brand-deep text-white px-4 py-2.5 rounded-[14px] flex items-center justify-between gap-3  border border-brand">
          <div className="flex items-center gap-3">
            <img src="/pwa-192x192.png" alt="أوردرك" className="w-9 h-9 rounded-[8px] " />
            <div className="text-start">
              <div className="text-xs font-bold">تثبيت تطبيق أوردرك على هاتفك</div>
              <div className="text-[13px] text-paper">لتجربة أسرع ووصول فوري لطلباتك</div>
            </div>
          </div>
          <button
            onClick={install}
            className="px-3.5 py-1.5 bg-warning-light hover:bg-warning-light text-ink font-bold text-xs rounded-[8px]  transition-transform active:scale-95 flex items-center gap-1.5 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تثبيت الآن</span>
          </button>
        </div>
      );
    }

    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-gradient-to-r from-brand-deep to-brand-deep hover:from-brand-deep hover:to-brand-deep text-white text-xs font-bold  transition-all active:scale-95"
        title="تثبيت تطبيق أوردرك على جهازك"
      >
        <img src="/icon.svg" alt="" className="w-4 h-4 rounded-full" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  // 2. iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-paper hover:bg-brand-light text-ink hover:text-brand border border-sand text-xs font-bold transition-all"
        >
          <img src="/icon.svg" alt="" className="w-4 h-4 rounded-full" />
          <span>تثبيت على الآيفون</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="w-full max-w-sm rounded-[14px] bg-white p-6  border border-brand text-start space-y-4">
              <div className="flex items-center justify-between border-b border-sand pb-3">
                <div className="flex items-center gap-2.5">
                  <img src="/pwa-192x192.png" alt="أوردرك" className="w-10 h-10 rounded-[14px] " />
                  <div>
                    <h3 className="text-sm font-bold text-ink">تثبيت تطبيق أوردرك فاقوس</h3>
                    <p className="text-[13px] text-ink-muted">على أجهزة iPhone و iPad</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 text-ink-muted hover:text-ink-muted rounded-full hover:bg-paper"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-ink leading-relaxed">
                <div className="flex items-start gap-3 p-3 bg-paper rounded-[14px] border border-sand">
                  <div className="w-7 h-7 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0 font-bold text-xs">
                    1
                  </div>
                  <div>
                    اضغط على زر <strong>المشاركة (Share)</strong> <Share2 className="w-3.5 h-3.5 inline mx-1 text-brand" /> أسفل شاشة متصفح Safari.
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-paper rounded-[14px] border border-sand">
                  <div className="w-7 h-7 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0 font-bold text-xs">
                    2
                  </div>
                  <div>
                    مرر لأسفل واختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-1 text-brand" />.
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-brand-light rounded-[14px] border border-brand text-brand font-bold">
                  <CheckCircle2 className="w-5 h-5 text-brand shrink-0 mt-0.5" />
                  <span>
                    سيظهر أيقونة وشعار «أوردرك» مباشرة على شاشة هاتفك مع تجربة تطبيق كاملة وسريعة.
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  recordAppInstall('ios');
                  setShowIOSGuide(false);
                }}
                className="w-full py-2.5 bg-brand hover:bg-brand text-white text-xs font-bold rounded-[8px] transition-colors"
              >
                تم التثبيت، شكراً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
