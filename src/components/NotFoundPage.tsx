import React from 'react';
import { Compass, Home } from 'lucide-react';

interface NotFoundPageProps {
  onBackToHome: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ onBackToHome }) => {
  return (
    <div className="max-w-lg mx-auto my-12 bg-surface rounded-[14px] border border-sand p-6 sm:p-8 text-center space-y-4">
      <div className="w-14 h-14 rounded-[14px] bg-brand-light text-brand flex items-center justify-center mx-auto">
        <Compass className="w-7 h-7" />
      </div>
      <h1 className="font-display text-[26px] text-ink">الصفحة غير موجودة (404)</h1>
      <p className="text-[15px] text-ink-muted">
        الرابط الذي تبحث عنه غير متاح حالياً أو تم نقله. يمكنك العودة إلى الصفحة الرئيسية وتصفح المتاجر والعروض.
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={onBackToHome}
          className="min-h-11 px-6 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </div>
    </div>
  );
};
