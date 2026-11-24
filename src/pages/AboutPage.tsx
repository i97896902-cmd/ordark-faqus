import React from 'react';
import {
  MapPin,
  Clock,
  ShieldCheck,
  Headphones,
  Store,
  Bike,
  ArrowRight,
} from 'lucide-react';
import { COMPLAINTS_CONTACT } from '../../shared';

interface AboutPageProps {
  onBackToHome: () => void;
  onNavigate: (page: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  onBackToHome,
  onNavigate,
}) => {
  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] lg:text-[36px] font-extrabold text-ink">
            من نحن — أوردرك فاقوس
          </h1>
          <p className="text-[15px] text-ink-soft mt-1">
            منصة توصيل الطلبات والمطاعم والسوبر ماركت الأولى لأهل فاقوس والشرقية
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToHome}
          className="min-h-[44px] px-4 py-2 rounded-[12px] bg-tile text-ink text-[14px] font-bold flex items-center gap-2 active:scale-[.98] transition-transform duration-120 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </div>

      {/* Hero Info Card */}
      <section
        aria-labelledby="about-mission-heading"
        className="rounded-[20px] bg-mint-soft border border-mint p-6 lg:p-8 space-y-4"
      >
        <h2
          id="about-mission-heading"
          className="text-[22px] font-extrabold text-ink"
        >
          رسالتنا في فاقوس
        </h2>
        <p className="text-[15px] text-ink leading-relaxed max-w-[70ch]">
          انطلقت منصة «أوردرك فاقوس» لتسهيل طلب الطعام ومقاضي السوبر ماركت والحلويات
          من أشهر المتاجر المحلية في مدينة فاقوس وقرى المركز، مع متابعة حية لحالة
          الطلب خطوة بخطوة منذ قبوله في المتجر وحتى وصول الكابتن لباب بيتك.
        </p>
      </section>

      {/* Core Pillars */}
      <section aria-labelledby="about-pillars-heading" className="space-y-4">
        <h2
          id="about-pillars-heading"
          className="text-[22px] font-extrabold text-ink"
        >
          لماذا يختارنا أهل فاقوس؟
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[16px] bg-tile p-5 space-y-2">
            <div className="w-11 h-11 rounded-full bg-paper border border-brand flex items-center justify-center text-brand">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-[16px] font-bold text-ink">توصيل سريع ومرتب</h3>
            <p className="text-[14px] text-ink-soft">
              شبكة مناديب محترفين تغطي شوارع فاقوس الرئيسية (شارع الدروس، المنشية،
              الساحة، كفر العدوي، كفر البلاسي، وأحمد حلمي).
            </p>
          </div>

          <div className="rounded-[16px] bg-tile p-5 space-y-2">
            <div className="w-11 h-11 rounded-full bg-paper border border-brand flex items-center justify-center text-brand">
              <Store className="w-5 h-5" />
            </div>
            <h3 className="text-[16px] font-bold text-ink">أفضل المتاجر المحلية</h3>
            <p className="text-[14px] text-ink-soft">
              قوائم محدثة بالأسعار الحقيقية من المطاعم والكافيهات ومحلات الحلويات
              والسوبر ماركت في منطقتك.
            </p>
          </div>

          <div className="rounded-[16px] bg-tile p-5 space-y-2">
            <div className="w-11 h-11 rounded-full bg-paper border border-brand flex items-center justify-center text-brand">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-[16px] font-bold text-ink">دفع آمن وموثوق</h3>
            <p className="text-[14px] text-ink-soft">
              ادفع نقداً عند الاستلام أو عبر المحافظ الإلكترونية وإنستا باي مع رمز
              تأكيد استلام (PIN) لضمان حقك.
            </p>
          </div>

          <div className="rounded-[16px] bg-tile p-5 space-y-2">
            <div className="w-11 h-11 rounded-full bg-paper border border-brand flex items-center justify-center text-brand">
              <Headphones className="w-5 h-5" />
            </div>
            <h3 className="text-[16px] font-bold text-ink">دعم فني والشكاوى</h3>
            <p className="text-[14px] text-ink-soft">
              فريق تشغيل محلي في فاقوس يتابع طلبك لحظة بلحظة. للشكاوى ({COMPLAINTS_CONTACT.name}):{' '}
              <a
                href={COMPLAINTS_CONTACT.telHref}
                dir="ltr"
                className="font-mono font-bold text-brand hover:underline"
              >
                {COMPLAINTS_CONTACT.phone}
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="rounded-[20px] bg-mint p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center sm:text-start">
          <h2 className="text-[20px] font-extrabold text-ink flex items-center justify-center sm:justify-start gap-2">
            <MapPin className="w-5 h-5 text-brand" />
            <span>هل لديك متجر في فاقوس أو ترغب بالعمل كمندوب؟</span>
          </h2>
          <p className="text-[14px] text-ink-soft">
            انضم لشركاء النجاح في أوردرك فاقوس أو اطلب مندوباً لمشوار خاص في أي وقت.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('join_partner')}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-ink text-paper text-[14px] font-bold active:scale-[.98] transition-transform duration-120 cursor-pointer"
          >
            انضم كشريك معنا
          </button>
          <button
            type="button"
            onClick={() => onNavigate('custom_order')}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-paper text-ink border border-sand text-[14px] font-bold flex items-center gap-2 active:scale-[.98] transition-transform duration-120 cursor-pointer"
          >
            <Bike className="w-4 h-4 text-brand" />
            <span>اطلب مندوب خاص</span>
          </button>
        </div>
      </section>
    </div>
  );
};
