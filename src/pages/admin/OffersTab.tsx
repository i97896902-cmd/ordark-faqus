import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  LayoutTemplate,
  RotateCcw,
  CheckCircle2,
  Bike,
} from 'lucide-react';
import { Offer, Order, HeroSlideConfig } from '../../types';
import {
  DEFAULT_HERO_SLIDES,
  HERO_BANNERS_UPDATED_EVENT,
  getInstantHeroSlides,
  getPlatformSettings,
  saveHeroSlides,
} from '../../services/adminService';
import { recordAdminActivity } from './adminConstants';

interface OffersTabProps {
  offers: Offer[];
  orders: Order[];
  onRefreshOffers: () => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

export const OffersTab: React.FC<OffersTabProps> = ({
  orders,
  actorName,
  onNotify,
  onActivityLogged,
}) => {
  // Hero Banner Slides Control State
  const [heroSlides, setHeroSlides] = useState<HeroSlideConfig[]>(() =>
    getInstantHeroSlides()
  );
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [isSavingHero, setIsSavingHero] = useState(false);

  useEffect(() => {
    let mounted = true;
    getPlatformSettings()
      .then((s) => {
        if (mounted && Array.isArray(s.heroSlides) && s.heroSlides.length > 0) {
          setHeroSlides(s.heroSlides);
        }
      })
      .catch(() => {});

    const onHeroEvent = (e: Event) => {
      const custom = e as CustomEvent<HeroSlideConfig[]>;
      if (Array.isArray(custom.detail) && custom.detail.length > 0) {
        setHeroSlides(custom.detail);
      }
    };
    window.addEventListener(HERO_BANNERS_UPDATED_EVENT, onHeroEvent);
    return () => {
      mounted = false;
      window.removeEventListener(HERO_BANNERS_UPDATED_EVENT, onHeroEvent);
    };
  }, []);

  const currentHeroSlide = heroSlides[activeHeroIdx] ?? heroSlides[0];

  const freeDeliveryOrdersCount = useMemo(() => {
    return orders.filter(
      (o) =>
        o.deliveryFee === 0 &&
        o.status !== 'cancelled' &&
        o.status !== 'rejected'
    ).length;
  }, [orders]);

  const handleUpdateHeroSlideField = (
    idx: number,
    field: keyof HeroSlideConfig,
    value: string
  ) => {
    setHeroSlides((prev) =>
      prev.map((slide, i) => (i === idx ? { ...slide, [field]: value } : slide))
    );
  };

  const handleAddHeroSlide = () => {
    const newSlide: HeroSlideConfig = {
      id: `hero-slide-${Date.now()}`,
      titlePrefix: 'توصيل مجاني',
      highlight: 'لأول طلب !',
      subtitle: 'توصيل مجاني تلقائياً لأول أوردر بشكل عام لكل مستخدم جديد',
      ctaLabel: 'اطلب الآن',
      image: '/hero/burger-combo.png',
      isActive: true,
    };
    setHeroSlides((prev) => {
      const next = [...prev, newSlide];
      setActiveHeroIdx(next.length - 1);
      return next;
    });
  };

  const handleDeleteHeroSlide = (idx: number) => {
    if (heroSlides.length <= 1) return;
    setHeroSlides((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setActiveHeroIdx((curr) => Math.min(curr, next.length - 1));
      return next;
    });
  };

  const handleResetHeroSlides = () => {
    setHeroSlides(DEFAULT_HERO_SLIDES.map((s) => ({ ...s })));
    setActiveHeroIdx(0);
  };

  const handleSaveHeroBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingHero(true);
    try {
      const cleaned = heroSlides.map((s, idx) => ({
        id: s.id || `hero-slide-${idx + 1}`,
        titlePrefix: s.titlePrefix.trim() || 'اطلب أكلك',
        highlight: s.highlight.trim() || 'المفضل !',
        subtitle:
          s.subtitle.trim() ||
          'توصيل مجاني تلقائياً لأول أوردر بشكل عام لكل مستخدم جديد',
        ctaLabel: s.ctaLabel.trim() || 'اطلب الآن',
        image: s.image?.trim() || '/hero/burger-combo.png',
        isActive: true,
      }));
      await saveHeroSlides(cleaned);
      setHeroSlides(cleaned);
      recordAdminActivity(
        'تحديث نصوص البانر الرئيسي (Hero Banner)',
        `${cleaned[0]?.titlePrefix} ${cleaned[0]?.highlight}`,
        actorName
      );
      onActivityLogged();
      onNotify('تم حفظ نصوص البانر الرئيسي بنجاح', 'success');
    } catch {
      onNotify('تعذر حفظ نصوص البانر الرئيسي.', 'error');
    } finally {
      setIsSavingHero(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Automatic First-Order Free Delivery Policy Card */}
      <section className="bg-white rounded-[14px] border border-sand p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-[10px] bg-brand-light text-brand flex items-center justify-center shrink-0">
            <Bike className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-bold text-ink">
                العرض التلقائي المفعّل: توصيل مجاني لأول أوردر بشكل عام لكل مستخدم جديد
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-brand-light text-brand">
                مفعّل تلقائياً بدون كوبونات
              </span>
            </div>
            <p className="text-[13px] text-ink-muted">
              تم إلغاء نظام أكواد الكوبونات نهائياً — يحصل كل مستخدم جديد تلقائياً على توصيل مجاني لأول طلب له بشكل عام (بدون حد أدنى وبقيمة توصيل 0 ج.م لمرة واحدة فقط).
            </p>
          </div>
        </div>

        <div className="bg-paper rounded-[10px] border border-sand px-4 py-3 text-center shrink-0">
          <div className="text-[12px] text-ink-muted">طلبات استفادت بالتوصيل المجاني</div>
          <div className="text-[20px] font-bold font-mono text-brand mt-0.5">
            {freeDeliveryOrdersCount} طلب
          </div>
        </div>
      </section>

      {/* 2. Hero Banner Text & Slides Control */}
      <section className="bg-white rounded-[14px] border border-sand p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-sand">
          <div>
            <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
              <LayoutTemplate className="w-5 h-5 text-brand" />
              التحكم في نصوص البانر الرئيسي (الصفحة الرئيسية)
            </h2>
            <p className="text-[13px] text-ink-muted">
              عدّل العنوان الرئيسي والكلمة الذهبية والوصف ونص الزر الذي يظهر للعملاء أعلى الصفحة الرئيسية
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetHeroSlides}
            className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-paper border border-sand text-[12px] font-bold text-ink-secondary hover:text-ink flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة النصوص الافتراضية</span>
          </button>
        </div>

        {/* Slide Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {heroSlides.map((slide, idx) => (
            <button
              key={slide.id || idx}
              type="button"
              onClick={() => setActiveHeroIdx(idx)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-[8px] text-[13px] font-bold transition-colors cursor-pointer ${
                idx === activeHeroIdx
                  ? 'bg-brand text-white'
                  : 'bg-paper text-ink border border-sand hover:bg-sand/40'
              }`}
            >
              شريحة {idx + 1}: {slide.titlePrefix} {slide.highlight}
            </button>
          ))}

          {heroSlides.length < 6 && (
            <button
              type="button"
              onClick={handleAddHeroSlide}
              className="min-h-[40px] px-3.5 py-1.5 rounded-[8px] bg-mint-soft text-brand border border-mint text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة شريحة جديدة</span>
            </button>
          )}
        </div>

        {currentHeroSlide && (
          <form onSubmit={handleSaveHeroBanner} className="space-y-4">
            {/* Live Preview Box */}
            <div className="rounded-[14px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night p-4 text-paper flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-amber/90">
                  معاينة مباشرة للشريحة {activeHeroIdx + 1}:
                </span>
                <div className="text-[22px] font-extrabold leading-tight">
                  <span>{currentHeroSlide.titlePrefix || 'اطلب أكلك'} </span>
                  <span className="text-amber underline decoration-amber/80">
                    {currentHeroSlide.highlight || 'المفضل !'}
                  </span>
                </div>
                <p className="text-[13px] text-paper/90">
                  {currentHeroSlide.subtitle ||
                    'توصيل مجاني لأول أوردر بشكل عام لكل مستخدم جديد'}
                </p>
              </div>
              <span className="self-start sm:self-center px-4 py-2 rounded-full bg-amber text-brand-deep text-[13px] font-extrabold shrink-0">
                {currentHeroSlide.ctaLabel || 'اطلب الآن'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  العنوان الرئيسي (الجزء الأول باللون الأبيض)
                </label>
                <input
                  type="text"
                  value={currentHeroSlide.titlePrefix}
                  onChange={(e) =>
                    handleUpdateHeroSlideField(activeHeroIdx, 'titlePrefix', e.target.value)
                  }
                  placeholder="مثال: اطلب أكلك"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink"
                />
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  الكلمة المميزة (باللون الذهبي وتحتها خط)
                </label>
                <input
                  type="text"
                  value={currentHeroSlide.highlight}
                  onChange={(e) =>
                    handleUpdateHeroSlideField(activeHeroIdx, 'highlight', e.target.value)
                  }
                  placeholder="مثال: المفضل !"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  النص الفرعي / الوصف تحت العنوان
                </label>
                <input
                  type="text"
                  value={currentHeroSlide.subtitle}
                  onChange={(e) =>
                    handleUpdateHeroSlideField(activeHeroIdx, 'subtitle', e.target.value)
                  }
                  placeholder="مثال: توصيل مجاني لأول أوردر بشكل عام لكل مستخدم جديد"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] text-ink"
                />
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  نص الزر الأصفر
                </label>
                <input
                  type="text"
                  value={currentHeroSlide.ctaLabel}
                  onChange={(e) =>
                    handleUpdateHeroSlideField(activeHeroIdx, 'ctaLabel', e.target.value)
                  }
                  placeholder="مثال: اطلب الآن"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] font-bold text-ink"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sand">
              {heroSlides.length > 1 ? (
                <button
                  type="button"
                  onClick={() => handleDeleteHeroSlide(activeHeroIdx)}
                  className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-white border border-sand text-hibiscus hover:bg-hibiscus-soft/40 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف الشريحة {activeHeroIdx + 1}</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="submit"
                disabled={isSavingHero}
                className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSavingHero ? 'جاري حفظ نصوص البانر...' : 'حفظ نصوص البانر الرئيسي'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
