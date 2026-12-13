import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Copy, Check, Tag, Edit3 } from 'lucide-react';
import { Offer, HeroSlideConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_HERO_SLIDES,
  HERO_BANNERS_UPDATED_EVENT,
  getInstantHeroSlides,
  subscribePlatformSettings,
} from '../services/adminService';
import {
  normalizeBannerImageUrl,
  sortHeroSlides,
  validateBannerLinkUrl,
} from '../services/bannerService';
import { HeroBannerEditorModal } from './HeroBannerEditorModal';

export interface HeroSlideData {
  id: string;
  titlePrefix: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  mobileImage?: string;
  linkUrl?: string;
  offerCode?: string;
  showOverlayText: boolean;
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
  const [failedImageKeys, setFailedImageKeys] = useState<Record<string, boolean>>({});
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const unsubSettings = subscribePlatformSettings((settings) => {
      if (Array.isArray(settings.heroSlides) && settings.heroSlides.length > 0) {
        setConfiguredSlides(settings.heroSlides);
      }
    });

    const handleHeroUpdated = (e: Event) => {
      const custom = e as CustomEvent<HeroSlideConfig[]>;
      if (Array.isArray(custom.detail) && custom.detail.length > 0) {
        setConfiguredSlides(custom.detail);
      }
    };

    window.addEventListener(HERO_BANNERS_UPDATED_EVENT, handleHeroUpdated);
    return () => {
      unsubSettings();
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

  const activeOffers = useMemo(() => offers.filter((o) => o.isActive), [offers]);

  const slides: HeroSlideData[] = useMemo(() => {
    const firstOffer = activeOffers[0];
    const sorted = sortHeroSlides(configuredSlides);
    const activeConfig = sorted.filter((s) => s.isActive !== false);
    const sourceList = activeConfig.length > 0 ? activeConfig : DEFAULT_HERO_SLIDES;

    return sourceList.map((item, idx) => {
      const rawDesktop = normalizeBannerImageUrl(item.image || '');
      const normalizedDesktop =
        rawDesktop && rawDesktop !== '/hero/burger-combo.png'
          ? rawDesktop
          : '/hero/default-banner.jpg';
      const normalizedMobile = item.mobileImage
        ? normalizeBannerImageUrl(item.mobileImage) || undefined
        : undefined;
      const showOverlayText = item.showOverlayText === true;

      return {
        id: item.id || `hero-slide-${idx + 1}`,
        titlePrefix: (item.titlePrefix || '').trim(),
        highlight: (item.highlight || '').trim(),
        subtitle: (item.subtitle || '').trim(),
        ctaLabel: (item.ctaLabel || '').trim(),
        image: normalizedDesktop,
        mobileImage: normalizedMobile,
        linkUrl:
          item.linkUrl && validateBannerLinkUrl(item.linkUrl).valid
            ? item.linkUrl.trim()
            : undefined,
        offerCode: item.offerCode || firstOffer?.code,
        showOverlayText,
      };
    });
  }, [configuredSlides, activeOffers]);

  useEffect(() => {
    if (currentIndex >= slides.length) {
      setCurrentIndex(0);
    }
  }, [currentIndex, slides.length]);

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
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2500);
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-label="جاري تحميل البانر الرئيسي"
        className="w-full h-[185px] sm:h-[240px] md:h-[290px] rounded-[20px] bg-tile animate-pulse"
      />
    );
  }

  if (singleTicket) {
    const firstActiveOffer = activeOffers[0];
    if (!firstActiveOffer) return null;
    return (
      <section aria-label="تذكرة العرض المميز" className="w-full">
        <OfferTicket offer={firstActiveOffer} copiedCode={copiedCode} onCopy={handleCopy} />
      </section>
    );
  }

  const activeSlide = slides[currentIndex] ?? slides[0]!;
  const hasCustomImage = activeSlide.image !== '/hero/default-banner.jpg';
  const isImageOnlyMode = !activeSlide.showOverlayText;
  const slideImgKey = `${activeSlide.id}|${activeSlide.image}|${activeSlide.mobileImage || ''}`;
  const hasFailed = Boolean(failedImageKeys[slideImgKey]);
  const displaySrc = hasFailed ? '/hero/default-banner.jpg' : activeSlide.image;
  const altText =
    `${activeSlide.titlePrefix} ${activeSlide.highlight}`.trim() ||
    `بانر اوردارك الرئيسي ${currentIndex + 1}`;

  const handleBannerAction = () => {
    if (activeSlide.linkUrl) {
      if (activeSlide.linkUrl.startsWith('#')) {
        const target = document.getElementById(activeSlide.linkUrl.slice(1));
        target?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      window.location.assign(activeSlide.linkUrl);
      return;
    }
    if (onExploreOffers) {
      onExploreOffers();
    } else if (activeSlide.offerCode && onSelectOffer) {
      onSelectOffer(activeSlide.offerCode);
    }
  };

  const handlePrevSlide = () => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNextSlide = () => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const renderFullBleedPicture = () => (
    <picture key={slideImgKey} className="block w-full h-full">
      {!hasFailed && activeSlide.mobileImage && (
        <source media="(max-width: 767px)" srcSet={activeSlide.mobileImage} />
      )}
      <img
        src={displaySrc}
        alt={altText}
        width={1200}
        height={320}
        referrerPolicy="no-referrer"
        fetchPriority={currentIndex === 0 ? 'high' : 'auto'}
        decoding="async"
        onError={() => {
          if (!hasFailed) {
            setFailedImageKeys((prev) => ({ ...prev, [slideImgKey]: true }));
          }
        }}
        className="w-full h-full object-cover object-center block"
      />
    </picture>
  );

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
      className={`relative w-full rounded-[20px] overflow-hidden select-none ${
        isImageOnlyMode
          ? 'h-[190px] sm:h-[260px] md:h-[310px] lg:h-[350px] bg-tile border border-sand/60'
          : 'min-h-[195px] md:min-h-[252px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night'
      }`}
    >
      {isImageOnlyMode ? (
        /* Full Image-Only Banner Mode (target div#main-content > div > section:nth-of-type(1) > div:nth-of-type(1)) */
        <div
          key={`${activeSlide.id}-${currentIndex}`}
          className="relative z-10 w-full h-full animate-hero-slide"
        >
          {activeSlide.linkUrl &&
          (activeSlide.linkUrl.startsWith('https://') ||
            activeSlide.linkUrl.startsWith('http://')) ? (
            <a
              href={activeSlide.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={altText}
              className="block w-full h-full cursor-pointer"
            >
              {renderFullBleedPicture()}
            </a>
          ) : activeSlide.linkUrl ? (
            <button
              type="button"
              onClick={handleBannerAction}
              aria-label={altText}
              className="block w-full h-full p-0 border-0 bg-transparent cursor-pointer"
            >
              {renderFullBleedPicture()}
            </button>
          ) : (
            <div className="w-full h-full">{renderFullBleedPicture()}</div>
          )}
        </div>
      ) : (
        /* Branded Hero Slide with Optional Text Overlay */
        <>
          {hasCustomImage ? (
            <>
              <div className="absolute inset-0 w-full h-full">
                {renderFullBleedPicture()}
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-l from-ink/75 via-ink/40 to-transparent pointer-events-none"
              />
            </>
          ) : (
            <img
              src="/hero/leaves.svg"
              alt=""
              aria-hidden="true"
              width={1200}
              height={260}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
          )}

          <div
            key={`${activeSlide.id}-${currentIndex}`}
            className="relative z-10 h-full min-h-[195px] md:min-h-[252px] px-5 sm:px-8 lg:px-12 py-5 md:py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-hero-slide transition-all duration-300 ease-out"
          >
            <div className="relative z-20 max-w-[65%] sm:max-w-[60%] md:max-w-[54%] text-start space-y-2.5 md:space-y-3.5">
              {(activeSlide.titlePrefix || activeSlide.highlight) && (
                <h1 className="text-[28px] sm:text-[32px] lg:text-[48px] font-extrabold text-paper leading-[1.2] tracking-tight">
                  <span>{activeSlide.titlePrefix} </span>
                  {activeSlide.highlight && (
                    <span className="relative inline-block text-amber pb-1">
                      {activeSlide.highlight}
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
                  )}
                </h1>
              )}

              {activeSlide.subtitle && (
                <p className="text-[14px] sm:text-[16px] lg:text-[18px] font-medium text-paper/95 line-clamp-2 max-w-[46ch]">
                  {activeSlide.subtitle}
                </p>
              )}

              {activeSlide.ctaLabel && (
                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  {activeSlide.linkUrl &&
                  (activeSlide.linkUrl.startsWith('https://') ||
                    activeSlide.linkUrl.startsWith('http://')) ? (
                    <a
                      href={activeSlide.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-6 sm:px-7 py-2.5 rounded-full bg-amber text-brand-deep text-[14px] sm:text-[16px] font-extrabold inline-flex items-center gap-2 hover:brightness-105 active:scale-[.98] transition-all duration-200 cursor-pointer"
                    >
                      <span>{activeSlide.ctaLabel}</span>
                      <ChevronLeft className="w-4 h-4 stroke-[2.8]" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleBannerAction}
                      className="min-h-[44px] px-6 sm:px-7 py-2.5 rounded-full bg-amber text-brand-deep text-[14px] sm:text-[16px] font-extrabold inline-flex items-center gap-2 hover:brightness-105 active:scale-[.98] transition-all duration-200 cursor-pointer"
                    >
                      <span>{activeSlide.ctaLabel}</span>
                      <ChevronLeft className="w-4 h-4 stroke-[2.8]" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {!hasCustomImage && (
              <div className="absolute left-0 bottom-0 md:static md:w-[46%] flex items-end justify-end pointer-events-none animate-hero-image">
                <div className="relative w-[210px] sm:w-[290px] md:w-[430px] lg:w-[470px] -mb-3 md:-mb-6">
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

                  <picture key={slideImgKey}>
                    {!hasFailed && activeSlide.mobileImage && (
                      <source media="(max-width: 767px)" srcSet={activeSlide.mobileImage} />
                    )}
                    <img
                      src={displaySrc}
                      alt={altText}
                      width={470}
                      height={294}
                      referrerPolicy="no-referrer"
                      fetchPriority={currentIndex === 0 ? 'high' : 'auto'}
                      decoding="async"
                      onError={() => {
                        if (!hasFailed) {
                          setFailedImageKeys((prev) => ({ ...prev, [slideImgKey]: true }));
                        }
                      }}
                      className="w-full max-h-[190px] md:max-h-[250px] object-contain rounded-[14px] drop-shadow-xl"
                    />
                  </picture>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Admin Quick Edit Floating Action */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => setIsEditModalOpen(true)}
          aria-label="تعديل صور وإعدادات البانر الرئيسي"
          className="absolute top-3 left-3 z-20 min-h-[38px] px-3.5 py-1.5 rounded-full bg-ink/70 hover:bg-ink/85 text-paper border border-paper/30 text-[12px] sm:text-[13px] font-bold inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5 text-amber" />
          <span>تعديل البانر</span>
        </button>
      )}

      {/* Carousel Pagination Dots & Controls (shown when multiple slides exist) */}
      {slides.length > 1 && (
        <>
          <div
            role="tablist"
            aria-label="شرائح البانر"
            className="absolute bottom-2.5 right-4 sm:right-6 z-20 flex items-center gap-0.5 bg-ink/35 backdrop-blur-xs px-2 py-0.5 rounded-full"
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
                  className="min-w-[24px] min-h-[34px] flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-300 ${
                      isCurrent ? 'w-5 bg-paper' : 'w-2 bg-paper/55 hover:bg-paper/85'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="absolute bottom-2 left-3 sm:left-5 z-20 flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="البانر السابق"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center active:scale-[.98] transition-transform duration-120 cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-ink/55 hover:bg-ink/75 border border-paper/30 text-paper flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="البانر التالي"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center active:scale-[.98] transition-transform duration-120 cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-ink/55 hover:bg-ink/75 border border-paper/30 text-paper flex items-center justify-center">
                <ChevronLeft className="w-4 h-4" />
              </span>
            </button>
          </div>
        </>
      )}

      {isAdmin && (
        <HeroBannerEditorModal
          isOpen={isEditModalOpen}
          initialSlides={configuredSlides}
          initialSlideIndex={currentIndex}
          onClose={() => setIsEditModalOpen(false)}
          onSaved={(cleaned, nextIdx) => {
            setConfiguredSlides(cleaned);
            setCurrentIndex(nextIdx);
          }}
        />
      )}
    </section>
  );
};
