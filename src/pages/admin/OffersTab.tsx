import React, { useState, useEffect, useMemo } from 'react';
import {
  Tag,
  Plus,
  Trash2,
  Power,
  X,
  Calendar,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  LayoutTemplate,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { Offer, Order, HeroSlideConfig } from '../../types';
import {
  createOffer,
  deleteOffer,
  toggleOfferStatus,
} from '../../services/offerService';
import {
  DEFAULT_HERO_SLIDES,
  HERO_BANNERS_UPDATED_EVENT,
  getInstantHeroSlides,
  getPlatformSettings,
  saveHeroSlides,
} from '../../services/adminService';
import { recordAdminActivity } from './adminConstants';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface OffersTabProps {
  offers: Offer[];
  orders: Order[];
  onRefreshOffers: () => void;
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
}

export const OffersTab: React.FC<OffersTabProps> = ({
  offers,
  orders,
  onRefreshOffers,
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
      titlePrefix: 'عرض جديد',
      highlight: 'لفترة محدودة !',
      subtitle: 'اكتب وصف العرض أو النص الترويجي الذي يظهر للعملاء هنا',
      ctaLabel: 'اكتشف العروض',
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
        subtitle: s.subtitle.trim() || 'خصومات وعروض من أفضل المتاجر في منطقتك',
        ctaLabel: s.ctaLabel.trim() || 'اكتشف العروض',
        image: s.image?.trim() || '/hero/burger-combo.png',
        offerCode: s.offerCode?.trim() || undefined,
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

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [offerCode, setOfferCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [expiresAt, setExpiresAt] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [offerTitle, setOfferTitle] = useState('');
  const [minOrder, setMinOrder] = useState('100');
  const [maxDiscount, setMaxDiscount] = useState('50');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Offer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const createModalRef = useDialogAccessibility(showCreateModal, () =>
    setShowCreateModal(false)
  );
  const deleteModalRef = useDialogAccessibility(Boolean(deleteTarget), () =>
    setDeleteTarget(null)
  );

  // Calculate coupon usage count from orders
  const usageByCode = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((order) => {
      const maybeCoupon = (order as Order & { couponCode?: string }).couponCode;
      if (maybeCoupon) {
        const clean = maybeCoupon.trim().toUpperCase();
        counts[clean] = (counts[clean] || 0) + 1;
      }
    });
    return counts;
  }, [orders]);

  const handleToggleActive = async (offer: Offer) => {
    const nextState = !offer.isActive;
    try {
      await toggleOfferStatus(offer.id, nextState);
      onRefreshOffers();
      recordAdminActivity(
        nextState ? 'تفعيل كوبون الخصم' : 'إيقاف كوبون الخصم مؤقتاً',
        offer.code,
        actorName
      );
      onActivityLogged();
      onNotify(
        nextState
          ? `تم تفعيل كوبون «${offer.code}»`
          : `تم إيقاف كوبون «${offer.code}» مؤقتاً`,
        'success'
      );
    } catch {
      onNotify('تعذر تغيير حالة الكوبون.', 'error');
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const cleanCode = offerCode.trim().toUpperCase();
    const pct = Number(discountPercent);

    if (!cleanCode || cleanCode.length < 3) {
      nextErrors.code = 'يرجى إدخال كود خصم واضح (3 أحرف أو أرقام على الأقل).';
    }
    if (Number.isNaN(pct) || pct <= 0 || pct > 90) {
      nextErrors.discountPercent = 'نسبة الخصم يجب أن تكون بين 1% و 90%.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await createOffer({
        code: cleanCode,
        discountPercent: pct,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        title: offerTitle.trim() || `خصم ${pct}% بكود ${cleanCode}`,
        description: `استخدم الكود ${cleanCode} للحصول على خصم ${pct}%`,
        minOrder: Number(minOrder) || 0,
        maxDiscount: Number(maxDiscount) || 50,
        bannerImage: '/placeholders/restaurant.svg',
        isActive: true,
      });
      recordAdminActivity(`إنشاء كوبون خصم ${pct}%`, cleanCode, actorName);
      onActivityLogged();
      onRefreshOffers();
      onNotify(`تم إنشاء الكوبون «${cleanCode}»`, 'success');
      setShowCreateModal(false);
      setOfferCode('');
      setDiscountPercent('15');
      setExpiresAt('');
      setOfferTitle('');
      setErrors({});
    } catch {
      onNotify('تعذر إنشاء الكوبون الجديد.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteOffer(deleteTarget.id);
      recordAdminActivity('حذف كوبون الخصم نهائياً', deleteTarget.code, actorName);
      onActivityLogged();
      onRefreshOffers();
      onNotify(`تم حذف الكوبون «${deleteTarget.code}»`, 'success');
      setDeleteTarget(null);
    } catch {
      onNotify('تعذر حذف الكوبون.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Hero Banner Text & Slides Control */}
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
                  {currentHeroSlide.subtitle || 'خصومات وعروض من أفضل المتاجر في منطقتك'}
                </p>
              </div>
              <span className="self-start sm:self-center px-4 py-2 rounded-full bg-amber text-brand-deep text-[13px] font-extrabold shrink-0">
                {currentHeroSlide.ctaLabel || 'اكتشف العروض'}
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
                  placeholder="مثال: خصومات وعروض من أفضل المتاجر في منطقتك"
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
                  placeholder="مثال: اكتشف العروض"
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

      {/* 2. Coupons Header */}
      <div className="bg-white rounded-[14px] border border-sand p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold text-ink flex items-center gap-2">
            <Tag className="w-5 h-5 text-brand" />
            العروض وكوبونات الخصم ({offers.length})
          </h2>
          <p className="text-[13px] text-ink-muted">
            فعّل أو أوقف أي كوبون بضغطة واحدة وتابع عدد مرات استخدامه
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrors({});
            setShowCreateModal(true);
          }}
          className="min-h-[44px] px-4 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[13px] font-bold flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" />
          إنشاء كوبون جديد
        </button>
      </div>

      {/* Offers Cards */}
      {offers.length === 0 ? (
        <div className="bg-white rounded-[14px] border border-sand p-10 text-center space-y-2">
          <Tag className="w-10 h-10 text-ink-muted mx-auto stroke-[1.75]" />
          <p className="text-[17px] font-bold text-ink">لا توجد كوبونات خصم حالياً</p>
          <p className="text-[13px] text-ink-muted">
            أنشئ أول كوبون خصم لتشجيع العملاء على الطلب.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {offers.map((offer) => {
            const usedCount = usageByCode[offer.code.toUpperCase()] || 0;
            const isExpired =
              offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now();

            return (
              <article
                key={offer.id}
                className={`bg-white rounded-[14px] border p-4 flex flex-col justify-between gap-3 ${
                  offer.isActive && !isExpired
                    ? 'border-sand'
                    : 'border-sand bg-paper/60 opacity-85'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        dir="ltr"
                        className="inline-block px-3 py-1 rounded-[8px] bg-brand-soft text-brand font-bold text-[17px] tracking-wider border border-brand/20"
                      >
                        {offer.code}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold border ${
                        isExpired
                          ? 'bg-hibiscus-soft text-hibiscus border-hibiscus/20'
                          : offer.isActive
                          ? 'bg-success-soft text-success border-success/20'
                          : 'bg-sand text-ink-muted border-sand'
                      }`}
                    >
                      {isExpired ? 'منتهي' : offer.isActive ? 'مفعّل' : 'متوقف'}
                    </span>
                  </div>

                  <p className="text-[15px] font-bold text-ink">
                    خصم {offer.discountPercent}%{' '}
                    {offer.maxDiscount ? `(بحد أقصى ${offer.maxDiscount} ج.م)` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-muted">
                    <span>الحد الأدنى: {offer.minOrder} ج.م</span>
                    <span>مرات الاستخدام: {usedCount}</span>
                  </div>

                  {offer.expiresAt && (
                    <p className="text-[13px] text-ink-muted flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      ينتهي: {new Date(offer.expiresAt).toLocaleDateString('ar-EG')}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-sand flex items-center justify-between gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={offer.isActive}
                    onClick={() => handleToggleActive(offer)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-[8px] text-[13px] font-bold flex items-center gap-1.5 border transition-colors ${
                      offer.isActive
                        ? 'bg-paper text-ink border-sand hover:bg-sand/50'
                        : 'bg-brand text-white border-brand hover:bg-brand-deep'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                    {offer.isActive ? 'إيقاف الكوبون' : 'تفعيل الكوبون'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(offer)}
                    aria-label={`حذف الكوبون ${offer.code}`}
                    className="min-h-[44px] px-3 py-2 rounded-[8px] bg-white border border-sand text-hibiscus hover:bg-hibiscus-soft/40 text-[13px] font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-4 h-4" />
                    حذف
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Simplified Create Offer Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={createModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-offer-title"
            className="bg-white rounded-[14px] border border-sand shadow-modal w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-sand">
              <h3 id="create-offer-title" className="text-[17px] font-bold text-ink">
                إنشاء كوبون خصم جديد
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOffer} className="space-y-3">
              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  كود الخصم *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={offerCode}
                  onChange={(e) => {
                    setOfferCode(e.target.value.toUpperCase());
                    if (errors.code) setErrors((prev) => ({ ...prev, code: '' }));
                  }}
                  placeholder="FAQOUS20"
                  className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink uppercase ${
                    errors.code ? 'border-hibiscus' : 'border-sand'
                  }`}
                />
                {errors.code && (
                  <p className="text-[13px] font-bold text-hibiscus mt-1">
                    {errors.code}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    نسبة الخصم (%) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={discountPercent}
                    onChange={(e) => {
                      setDiscountPercent(e.target.value);
                      if (errors.discountPercent) {
                        setErrors((prev) => ({ ...prev, discountPercent: '' }));
                      }
                    }}
                    className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] font-bold text-ink ${
                      errors.discountPercent ? 'border-hibiscus' : 'border-sand'
                    }`}
                  />
                  {errors.discountPercent && (
                    <p className="text-[13px] font-bold text-hibiscus mt-1">
                      {errors.discountPercent}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    تاريخ الانتهاء (اختياري)
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[13px] text-ink"
                  />
                </div>
              </div>

              {/* Collapsible Extra Options */}
              <div className="border border-sand rounded-[14px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-paper flex items-center justify-between text-[13px] font-bold text-ink-secondary hover:text-ink"
                >
                  <span>خيارات إضافية (الحد الأدنى والأقصى للخصم)</span>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showAdvanced && (
                  <div className="p-3.5 space-y-3 bg-white border-t border-sand">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                          الحد الأدنى للطلب (ج.م)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={minOrder}
                          onChange={(e) => setMinOrder(e.target.value)}
                          className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                          الحد الأقصى للخصم (ج.م)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={maxDiscount}
                          onChange={(e) => setMaxDiscount(e.target.value)}
                          className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                        عنوان العرض الترويجي
                      </label>
                      <input
                        type="text"
                        value={offerTitle}
                        onChange={(e) => setOfferTitle(e.target.value)}
                        placeholder="مثال: خصم خاص لأهل فاقوس"
                        className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-sand flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold disabled:opacity-50"
                >
                  {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء الكوبون'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Offer Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={deleteModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-offer-title"
            className="bg-white rounded-[14px] border border-sand shadow-modal w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[8px] bg-hibiscus-soft text-hibiscus flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-offer-title" className="text-[17px] font-bold text-ink">
                  حذف الكوبون «{deleteTarget.code}»
                </h3>
                <p className="text-[13px] text-ink-secondary mt-1">
                  يمكنك إيقاف الكوبون مؤقتاً بدلاً من حذفه نهائياً. هل أنت متأكد من الحذف النهائي؟
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 py-2 rounded-[8px] bg-hibiscus hover:bg-hibiscus-deep text-white text-[15px] font-bold"
              >
                {isDeleting ? 'جاري الحذف...' : 'حذف الكوبون نهائياً'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
