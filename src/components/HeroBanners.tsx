import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Tag,
  Edit3,
  Plus,
  Trash2,
  RotateCcw,
  X,
} from 'lucide-react';
import { Offer, HeroSlideConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_HERO_SLIDES,
  HERO_BANNERS_UPDATED_EVENT,
  getInstantHeroSlides,
  getPlatformSettings,
  saveHeroSlides,
} from '../services/adminService';

export interface HeroSlideData {
  id: string;
  titlePrefix: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  offerCode?: string;
}

interface HeroBannersProps {
  offers: Offer[];
  onSelectOffer?: (code: string) => void;
  onExploreOffers?: () => void;
  singleTicket?: boolean;
  loading?: boolean;
}

export const OfferTicket: React.FC<{
  offer: Offer;
  copiedCode: string | null;
  onCopy: (code: string) => void;
}> = ({ offer, copiedCode, onCopy }) => {
  const isCopied = copiedCode === offer.code;

  return (
    <article
      aria-label={`تذكرة عرض ${offer.title}`}
      className="snap-center shrink-0 w-full bg-paper border border-sand rounded-[16px] overflow-hidden flex flex-col sm:flex-row items-stretch"
    >
      <div className="flex-1 p-4 sm:p-5 flex items-center gap-4">
        <div className="w-20 h-20 rounded-[12px] bg-mint-soft border border-mint flex flex-col items-center justify-center shrink-0 text-brand">
          <span className="text-[28px] font-extrabold leading-none">
            {offer.discountPercent}%
          </span>
          <span className="text-[13px] font-bold mt-0.5">خصم فوري</span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Tag className="w-4 h-4 text-brand shrink-0" />
            <span className="text-[13px] font-bold text-brand">
              {offer.badgeText || 'عرض حصري'}
            </span>
          </div>
          <h3 className="text-[16px] font-bold text-ink truncate">{offer.title}</h3>
          <p className="text-[14px] text-ink-soft line-clamp-2 mt-0.5">
            {offer.description}
          </p>
          <div className="flex items-center gap-4 mt-2 text-[13px] text-ink-soft">
            <span>الحد الأدنى: {offer.minOrder} ج.م</span>
            {offer.maxDiscount && <span>أقصى خصم: {offer.maxDiscount} ج.م</span>}
          </div>
        </div>
      </div>

      <div className="relative border-t sm:border-t-0 sm:border-s border-dashed border-sand bg-tile/60 p-4 sm:w-52 flex sm:flex-col items-center justify-between sm:justify-center gap-3">
        <div className="text-start sm:text-center">
          <div className="text-[13px] text-ink-soft">كود الكوبون</div>
          <div
            dir="ltr"
            className="font-mono text-[16px] font-bold tracking-wider text-ink select-all"
          >
            {offer.code}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onCopy(offer.code)}
          aria-label={`نسخ كود الخصم ${offer.code}`}
          className={`min-h-[44px] px-4 rounded-[12px] text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            isCopied
              ? 'bg-brand text-paper'
              : 'bg-paper border border-sand text-ink hover:bg-mint-soft'
          }`}
        >
          {isCopied ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>تم النسخ</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 shrink-0" />
              <span>انسخ الكود</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
};

export const HeroBanners: React.FC<HeroBannersProps> = ({
  offers,
  onSelectOffer,
  onExploreOffers,
  singleTicket = false,
  loading = false,
}) => {
  const { isAdmin } = useAuth();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const [configuredSlides, setConfiguredSlides] = useState<HeroSlideConfig[]>(() =>
    getInstantHeroSlides()
  );
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [draftSlides, setDraftSlides] = useState<HeroSlideConfig[]>([]);
  const [editingSlideIdx, setEditingSlideIdx] = useState(0);
  const [isSavingHero, setIsSavingHero] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getPlatformSettings()
      .then((settings) => {
        if (mounted && Array.isArray(settings.heroSlides) && settings.heroSlides.length > 0) {
          setConfiguredSlides(settings.heroSlides);
        }
      })
      .catch(() => {});

    const handleHeroUpdated = (e: Event) => {
      const custom = e as CustomEvent<HeroSlideConfig[]>;
      if (Array.isArray(custom.detail) && custom.detail.length > 0) {
        setConfiguredSlides(custom.detail);
      }
    };

    window.addEventListener(HERO_BANNERS_UPDATED_EVENT, handleHeroUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(HERO_BANNERS_UPDATED_EVENT, handleHeroUpdated);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener?.('change', listener);
    return () => mediaQuery.removeEventListener?.('change', listener);
  }, []);

  const activeOffers = useMemo(
    () => offers.filter((o) => o.isActive),
    [offers]
  );

  // Build hero slides from Admin-configured slides (with fallback toDEFAULT_HERO_SLIDES)
  const slides: HeroSlideData[] = useMemo(() => {
    const firstOffer = activeOffers[0];
    const activeConfig = configuredSlides.filter((s) => s.isActive !== false);
    const sourceList = activeConfig.length > 0 ? activeConfig : DEFAULT_HERO_SLIDES;

    return sourceList.map((item, idx) => ({
      id: item.id || `hero-slide-${idx + 1}`,
      titlePrefix: item.titlePrefix || 'اطلب أكلك',
      highlight: item.highlight || 'المفضل !',
      subtitle: item.subtitle || 'خصومات وعروض من أفضل المتاجر في منطقتك',
      ctaLabel: item.ctaLabel || 'اكتشف العروض',
      image: item.image || '/hero/burger-combo.png',
      offerCode: item.offerCode || firstOffer?.code,
    }));
  }, [configuredSlides, activeOffers]);

  // Auto-advance every 6 seconds unless paused, editing, or prefers-reduced-motion
  useEffect(() => {
    if (
      singleTicket ||
      isPaused ||
      isEditModalOpen ||
      prefersReducedMotion ||
      slides.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [singleTicket, isPaused, isEditModalOpen, prefersReducedMotion, slides.length]);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    onSelectOffer?.(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2500);
  };

  const handleOpenEditor = () => {
    const initialDraft =
      configuredSlides.length > 0
        ? configuredSlides.map((s) => ({ ...s }))
        : DEFAULT_HERO_SLIDES.map((s) => ({ ...s }));
    setDraftSlides(initialDraft);
    setEditingSlideIdx(Math.min(currentIndex, initialDraft.length - 1));
    setSaveMessage(null);
    setIsEditModalOpen(true);
  };

  const handleUpdateDraftField = (
    idx: number,
    field: keyof HeroSlideConfig,
    value: string
  ) => {
    setDraftSlides((prev) =>
      prev.map((slide, i) => (i === idx ? { ...slide, [field]: value } : slide))
    );
  };

  const handleAddDraftSlide = () => {
    const newSlide: HeroSlideConfig = {
      id: `hero-slide-${Date.now()}`,
      titlePrefix: 'عرض جديد',
      highlight: 'لفترة محدودة !',
      subtitle: 'اكتب وصف العرض أو النص الترويجي الذي يظهر للعملاء هنا',
      ctaLabel: 'اكتشف العروض',
      image: '/hero/burger-combo.png',
      isActive: true,
    };
    setDraftSlides((prev) => {
      const next = [...prev, newSlide];
      setEditingSlideIdx(next.length - 1);
      return next;
    });
  };

  const handleDeleteDraftSlide = (idx: number) => {
    if (draftSlides.length <= 1) return;
    setDraftSlides((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setEditingSlideIdx((curr) => Math.min(curr, next.length - 1));
      return next;
    });
  };

  const handleResetToDefaults = () => {
    setDraftSlides(DEFAULT_HERO_SLIDES.map((s) => ({ ...s })));
    setEditingSlideIdx(0);
  };

  const handleSaveHeroChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingHero(true);
    setSaveMessage(null);
    try {
      const cleaned = draftSlides.map((s, idx) => ({
        id: s.id || `hero-slide-${idx + 1}`,
        titlePrefix: s.titlePrefix.trim() || 'اطلب أكلك',
        highlight: s.highlight.trim() || 'المفضل !',
        subtitle: s.subtitle.trim() || 'خصومات وعروض من أفضل المتاجر في منطقتك',
        ctaLabel: s.ctaLabel.trim() || 'اكتشف العروض',
        image: s.image?.trim() || '/hero/burger-combo.png',
        offerCode: s.offerCode?.trim() || undefined,
        isActive: true,
      }));
      await saveHeroSlides(cleaned);
      setConfiguredSlides(cleaned);
      setCurrentIndex(Math.min(editingSlideIdx, cleaned.length - 1));
      setSaveMessage('تم حفظ نصوص البانر الرئيسي بنجاح ✓');
      setTimeout(() => {
        setIsEditModalOpen(false);
        setSaveMessage(null);
      }, 700);
    } catch {
      setSaveMessage('تعذر حفظ التعديلات، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSavingHero(false);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-label="جاري تحميل البانر الرئيسي"
        className="w-full h-[195px] md:h-[250px] rounded-[20px] bg-brand-deep animate-pulse"
      />
    );
  }

  if (singleTicket) {
    const firstActiveOffer = activeOffers[0];
    if (!firstActiveOffer) return null;
    return (
      <section aria-label="تذكرة العرض المميز" className="w-full">
        <OfferTicket
          offer={firstActiveOffer}
          copiedCode={copiedCode}
          onCopy={handleCopy}
        />
      </section>
    );
  }

  const activeSlide = slides[currentIndex] ?? slides[0]!;

  const handlePrevSlide = () => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNextSlide = () => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const currentDraftSlide = draftSlides[editingSlideIdx] ?? draftSlides[0];

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="بانرات العروض الرئيسية"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
      className="relative w-full min-h-[195px] md:min-h-[252px] rounded-[20px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night overflow-hidden select-none"
    >
      {/* Decorative Botanical Leaves SVG Overlay */}
      <img
        src="/hero/leaves.svg"
        alt=""
        aria-hidden="true"
        width={1200}
        height={260}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Slide Content Grid (RTL: Right Text Content, Left Product Image) */}
      <div
        key={`${activeSlide.id}-${currentIndex}`}
        className="relative z-10 h-full min-h-[195px] md:min-h-[252px] px-5 sm:px-8 lg:px-12 py-5 md:py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-hero-slide transition-all duration-300 ease-out"
      >
        {/* Right Side (Start in RTL): Real HTML Headline, Amber Highlight + Curved Underline, Subtitle, Amber Pill CTA */}
        <div className="relative z-20 max-w-[65%] sm:max-w-[60%] md:max-w-[54%] text-start space-y-2.5 md:space-y-3.5">
          <h1 className="text-[28px] sm:text-[32px] lg:text-[48px] font-extrabold text-paper leading-[1.2] tracking-tight">
            <span>{activeSlide.titlePrefix} </span>
            <span className="relative inline-block text-amber pb-1">
              {activeSlide.highlight}
              {/* Hand-drawn Amber Underline SVG */}
              <svg
                viewBox="0 0 180 18"
                fill="none"
                aria-hidden="true"
                className="absolute -bottom-1 right-0 w-full h-3.5 text-amber pointer-events-none"
              >
                <path
                  d="M6 12 C52 4, 128 4, 174 11"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M28 15 C74 10, 130 9, 166 14"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>

          <p className="text-[14px] sm:text-[16px] lg:text-[18px] font-medium text-paper/95 line-clamp-2 max-w-[46ch]">
            {activeSlide.subtitle}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (onExploreOffers) {
                  onExploreOffers();
                } else if (activeSlide.offerCode && onSelectOffer) {
                  onSelectOffer(activeSlide.offerCode);
                }
              }}
              className="min-h-[44px] px-6 sm:px-7 py-2.5 rounded-full bg-amber text-brand-deep text-[14px] sm:text-[16px] font-extrabold inline-flex items-center gap-2 hover:brightness-105 active:scale-[.98] transition-all duration-200 cursor-pointer"
            >
              <span>{activeSlide.ctaLabel}</span>
              <ChevronLeft className="w-4 h-4 stroke-[2.8]" />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenEditor}
                aria-label="تعديل الكلام والنصوص الظاهرة على البانر الرئيسي"
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-paper/15 hover:bg-paper/25 text-paper border border-paper/30 text-[13px] font-bold inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber" />
                <span>تعديل نص البانر</span>
              </button>
            )}
          </div>
        </div>

        {/* Left Side (End in RTL): Product Combo PNG + Sparkles */}
        <div className="absolute left-0 bottom-0 md:static md:w-[46%] flex items-end justify-end pointer-events-none animate-hero-image">
          <div className="relative w-[210px] sm:w-[290px] md:w-[430px] lg:w-[470px] -mb-3 md:-mb-6">
            {/* White Sparkle Rays on top-right of burger */}
            <svg
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
              className="hidden sm:block absolute top-4 right-8 w-9 h-9 text-paper"
            >
              <path
                d="M8 22 L26 8 M14 32 L36 22 M20 40 L40 36"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </svg>

            <img
              src={activeSlide.image}
              alt="وجبة برجر وبطاطس ومشروب غازي"
              width={470}
              height={294}
              fetchPriority={currentIndex === 0 ? 'high' : 'auto'}
              decoding="async"
              className="w-full h-auto object-contain drop-shadow-xl"
            />
          </div>
        </div>
      </div>

      {/* Bottom-Right Pagination Dots (RTL: right-5 bottom-3.5) */}
      <div
        role="tablist"
        aria-label="شرائح البانر"
        className="absolute bottom-2.5 right-4 sm:right-6 z-20 flex items-center gap-0.5"
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`الانتقال إلى البانر رقم ${idx + 1}`}
              onClick={() => setCurrentIndex(idx)}
              className="min-w-[28px] min-h-[44px] flex items-center justify-center cursor-pointer"
            >
              <span
                className={`block h-2 rounded-full transition-all duration-300 ${
                  isCurrent
                    ? 'w-5 bg-paper'
                    : 'w-2 bg-paper/45 hover:bg-paper/75'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Circular Prev/Next Arrows (RTL: left-4 bottom-2) */}
      <div className="absolute bottom-2 left-3 sm:left-5 z-20 flex items-center gap-1">
        <button
          type="button"
          onClick={handlePrevSlide}
          aria-label="البانر السابق"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-[.98] transition-transform duration-120 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-ink/45 hover:bg-ink/65 border border-paper/25 text-paper flex items-center justify-center">
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={handleNextSlide}
          aria-label="البانر التالي"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-[.98] transition-transform duration-120 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-ink/45 hover:bg-ink/65 border border-paper/25 text-paper flex items-center justify-center">
            <ChevronLeft className="w-4 h-4" />
          </span>
        </button>
      </div>

      {/* Admin Direct Hero Banner Text Editor Modal */}
      {isAdmin && isEditModalOpen && currentDraftSlide && (
        <div className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4 select-text">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hero-banner-editor-title"
            className="bg-white rounded-[16px] border border-sand shadow-modal w-full max-w-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto text-ink"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand">
              <div>
                <h2 id="hero-banner-editor-title" className="text-[17px] font-extrabold text-ink">
                  التحكم في نصوص البانر الرئيسي
                </h2>
                <p className="text-[13px] text-ink-muted">
                  عدّل الكلام الظاهر على شرائح البانر في الصفحة الرئيسية مباشرة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Slide Selector Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {draftSlides.map((s, idx) => (
                  <button
                    key={s.id || idx}
                    type="button"
                    onClick={() => setEditingSlideIdx(idx)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-[13px] font-bold transition-colors cursor-pointer ${
                      idx === editingSlideIdx
                        ? 'bg-brand text-white'
                        : 'bg-paper text-ink border border-sand hover:bg-sand/40'
                    }`}
                  >
                    شريحة {idx + 1}
                  </button>
                ))}
                {draftSlides.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddDraftSlide}
                    className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-mint-soft text-brand border border-mint text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة شريحة</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetToDefaults}
                className="min-h-[36px] px-2.5 py-1 rounded-[8px] text-[12px] font-bold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الافتراضي</span>
              </button>
            </div>

            <form onSubmit={handleSaveHeroChanges} className="space-y-3.5">
              {/* Live Mini Preview */}
              <div className="rounded-[12px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night p-4 text-paper space-y-1.5">
                <div className="text-[11px] font-bold text-amber/90">
                  معاينة الشريحة {editingSlideIdx + 1}:
                </div>
                <div className="text-[20px] font-extrabold leading-tight">
                  <span>{currentDraftSlide.titlePrefix || 'اطلب أكلك'} </span>
                  <span className="text-amber underline decoration-amber/80">
                    {currentDraftSlide.highlight || 'المفضل !'}
                  </span>
                </div>
                <div className="text-[13px] text-paper/90">
                  {currentDraftSlide.subtitle || 'خصومات وعروض من أفضل المتاجر في منطقتك'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    العنوان الرئيسي (باللون الأبيض) *
                  </label>
                  <input
                    type="text"
                    value={currentDraftSlide.titlePrefix}
                    onChange={(e) =>
                      handleUpdateDraftField(editingSlideIdx, 'titlePrefix', e.target.value)
                    }
                    placeholder="مثال: اطلب أكلك"
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    الكلمة المميزة (باللون الذهبي) *
                  </label>
                  <input
                    type="text"
                    value={currentDraftSlide.highlight}
                    onChange={(e) =>
                      handleUpdateDraftField(editingSlideIdx, 'highlight', e.target.value)
                    }
                    placeholder="مثال: المفضل !"
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  النص الفرعي / الوصف تحت العنوان *
                </label>
                <input
                  type="text"
                  value={currentDraftSlide.subtitle}
                  onChange={(e) =>
                    handleUpdateDraftField(editingSlideIdx, 'subtitle', e.target.value)
                  }
                  placeholder="مثال: خصومات وعروض من أفضل المتاجر في منطقتك"
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] text-ink"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    نص الزر الأصفر
                  </label>
                  <input
                    type="text"
                    value={currentDraftSlide.ctaLabel}
                    onChange={(e) =>
                      handleUpdateDraftField(editingSlideIdx, 'ctaLabel', e.target.value)
                    }
                    placeholder="مثال: اكتشف العروض"
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[14px] font-bold text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    رابط صورة البانر (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={currentDraftSlide.image || '/hero/burger-combo.png'}
                    onChange={(e) =>
                      handleUpdateDraftField(editingSlideIdx, 'image', e.target.value)
                    }
                    placeholder="/hero/burger-combo.png"
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[13px] text-ink text-right"
                  />
                </div>
              </div>

              {saveMessage && (
                <p className="text-[13px] font-bold text-brand">{saveMessage}</p>
              )}

              <div className="pt-3 border-t border-sand flex flex-wrap items-center justify-between gap-2">
                {draftSlides.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteDraftSlide(editingSlideIdx)}
                    className="min-h-[40px] px-3 py-1.5 rounded-[8px] bg-white border border-sand text-hibiscus hover:bg-hibiscus-soft/40 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>حذف هذه الشريحة</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[14px] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingHero}
                    className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingHero ? 'جاري الحفظ...' : 'حفظ نصوص البانر'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

