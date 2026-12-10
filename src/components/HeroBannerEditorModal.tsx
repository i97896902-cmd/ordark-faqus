import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, RotateCcw, X } from 'lucide-react';
import { HeroSlideConfig } from '../types';
import {
  DEFAULT_HERO_SLIDES,
  createDefaultHeroSlide,
  normalizeHeroSlides,
  saveHeroSlides,
} from '../services/adminService';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

interface HeroBannerEditorModalProps {
  isOpen: boolean;
  initialSlides: HeroSlideConfig[];
  initialSlideIndex: number;
  onClose: () => void;
  onSaved: (cleanedSlides: HeroSlideConfig[], activeIndex: number) => void;
}

export const HeroBannerEditorModal: React.FC<HeroBannerEditorModalProps> = ({
  isOpen,
  initialSlides,
  initialSlideIndex,
  onClose,
  onSaved,
}) => {
  const [draftSlides, setDraftSlides] = useState<HeroSlideConfig[]>([]);
  const [editingSlideIdx, setEditingSlideIdx] = useState(0);
  const [isSavingHero, setIsSavingHero] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dialogRef = useDialogAccessibility(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const base =
      initialSlides.length > 0
        ? initialSlides.map((s) => ({ ...s }))
        : DEFAULT_HERO_SLIDES.map((s) => ({ ...s }));
    setDraftSlides(base);
    setEditingSlideIdx(Math.max(0, Math.min(initialSlideIndex, base.length - 1)));
    setSaveMessage(null);
  }, [isOpen, initialSlides, initialSlideIndex]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const currentDraftSlide = draftSlides[editingSlideIdx] ?? draftSlides[0];
  if (!currentDraftSlide) return null;

  const handleUpdateField = (idx: number, field: keyof HeroSlideConfig, value: string) => {
    setDraftSlides((prev) =>
      prev.map((slide, i) => (i === idx ? { ...slide, [field]: value } : slide))
    );
  };

  const handleAddSlide = () => {
    const newSlide = createDefaultHeroSlide();
    setDraftSlides((prev) => {
      const next = [...prev, newSlide];
      setEditingSlideIdx(next.length - 1);
      return next;
    });
  };

  const handleDeleteSlide = (idx: number) => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingHero(true);
    setSaveMessage(null);
    try {
      const cleaned = normalizeHeroSlides(draftSlides);
      await saveHeroSlides(cleaned);
      const nextActiveIdx = Math.min(editingSlideIdx, cleaned.length - 1);
      onSaved(cleaned, nextActiveIdx);
      setSaveMessage('تم حفظ نصوص البانر الرئيسي بنجاح ✓');

      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setSaveMessage(null);
        onClose();
      }, 700);
    } catch {
      setSaveMessage('تعذر حفظ التعديلات، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSavingHero(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4 select-text"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hero-banner-editor-title"
        tabIndex={-1}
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
            onClick={onClose}
            aria-label="إغلاق"
            className="min-w-[40px] min-h-[40px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
                onClick={handleAddSlide}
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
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
              {currentDraftSlide.subtitle || 'اطلب من أشهر مطاعم ومتاجر فاقوس وتابع طلبك لحظة بلحظة'}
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
                onChange={(e) => handleUpdateField(editingSlideIdx, 'titlePrefix', e.target.value)}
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
                onChange={(e) => handleUpdateField(editingSlideIdx, 'highlight', e.target.value)}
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
              onChange={(e) => handleUpdateField(editingSlideIdx, 'subtitle', e.target.value)}
              placeholder="مثال: اطلب من أشهر مطاعم ومتاجر فاقوس وتابع طلبك لحظة بلحظة"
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
                onChange={(e) => handleUpdateField(editingSlideIdx, 'ctaLabel', e.target.value)}
                placeholder="مثال: اطلب الآن"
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
                onChange={(e) => handleUpdateField(editingSlideIdx, 'image', e.target.value)}
                placeholder="/hero/burger-combo.png"
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[13px] text-ink text-right"
              />
            </div>
          </div>

          {saveMessage && <p className="text-[13px] font-bold text-brand">{saveMessage}</p>}

          <div className="pt-3 border-t border-sand flex flex-wrap items-center justify-between gap-2">
            {draftSlides.length > 1 ? (
              <button
                type="button"
                onClick={() => handleDeleteSlide(editingSlideIdx)}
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
                onClick={onClose}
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
  );
};
