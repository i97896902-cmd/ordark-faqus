import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  RotateCcw,
  X,
  Upload,
  Link2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
} from 'lucide-react';
import { HeroSlideConfig } from '../types';
import {
  DEFAULT_HERO_SLIDES,
  createDefaultHeroSlide,
  normalizeHeroSlides,
  saveHeroSlides,
} from '../services/adminService';
import {
  uploadBannerImage,
  deleteBannerStorageAsset,
  validateBannerImageUrl,
  validateBannerLinkUrl,
  sortHeroSlides,
  moveHeroSlideOrder,
} from '../services/bannerService';
import { BANNER_LIMITS } from '../../shared';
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
  const [uploadingTarget, setUploadingTarget] = useState<'desktop' | 'mobile' | null>(null);
  const [saveMessage, setSaveMessage] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dialogRef = useDialogAccessibility(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const base =
      initialSlides.length > 0
        ? sortHeroSlides(initialSlides.map((s) => ({ ...s })))
        : sortHeroSlides(DEFAULT_HERO_SLIDES.map((s) => ({ ...s })));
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

  const handleUpdateField = <K extends keyof HeroSlideConfig>(
    idx: number,
    field: K,
    value: HeroSlideConfig[K]
  ) => {
    setDraftSlides((prev) =>
      prev.map((slide, i) => (i === idx ? { ...slide, [field]: value } : slide))
    );
  };

  const handleUploadFile = async (
    file: File | undefined,
    variant: 'desktop' | 'mobile'
  ) => {
    if (!file || !currentDraftSlide) return;
    setUploadingTarget(variant);
    setSaveMessage(null);

    try {
      const oldStoragePath =
        variant === 'desktop'
          ? currentDraftSlide.storagePath
          : currentDraftSlide.mobileStoragePath;

      const uploaded = await uploadBannerImage(file, currentDraftSlide.id, variant);
      setDraftSlides((prev) =>
        prev.map((slide, idx) =>
          idx === editingSlideIdx
            ? {
                ...slide,
                ...(variant === 'desktop'
                  ? { image: uploaded.downloadUrl, storagePath: uploaded.storagePath }
                  : {
                      mobileImage: uploaded.downloadUrl,
                      mobileStoragePath: uploaded.storagePath,
                    }),
              }
            : slide
        )
      );
      if (oldStoragePath && oldStoragePath !== uploaded.storagePath) {
        void deleteBannerStorageAsset(oldStoragePath);
      }
      setSaveMessage({
        text:
          variant === 'desktop'
            ? 'تم رفع صورة الديسكتوب بنجاح — اضغط حفظ لتثبيت التغيير'
            : 'تم رفع صورة الموبايل بنجاح — اضغط حفظ لتثبيت التغيير',
      });
    } catch (err) {
      setSaveMessage({
        text: err instanceof Error ? err.message : 'تعذر رفع الصورة، تحقق من الامتداد والحجم.',
        isError: true,
      });
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleAddSlide = () => {
    if (draftSlides.length >= BANNER_LIMITS.MAX_BANNERS) return;
    const newSlide = createDefaultHeroSlide(draftSlides.length + 1);
    setDraftSlides((prev) => {
      const next = [...prev, newSlide];
      setEditingSlideIdx(next.length - 1);
      return next;
    });
  };

  const handleDeleteSlide = (idx: number) => {
    if (draftSlides.length <= 1) return;
    const removed = draftSlides[idx];
    if (removed?.storagePath) void deleteBannerStorageAsset(removed.storagePath);
    if (removed?.mobileStoragePath) void deleteBannerStorageAsset(removed.mobileStoragePath);

    setDraftSlides((prev) => {
      const next = prev
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, order: i + 1 }));
      setEditingSlideIdx((curr) => Math.min(curr, next.length - 1));
      return next;
    });
  };

  const handleMoveSlide = (direction: 'up' | 'down') => {
    const moved = moveHeroSlideOrder(draftSlides, currentDraftSlide.id, direction);
    const nextIdx = moved.findIndex((s) => s.id === currentDraftSlide.id);
    setDraftSlides(moved);
    if (nextIdx >= 0) setEditingSlideIdx(nextIdx);
  };

  const handleResetToDefaults = () => {
    setDraftSlides(DEFAULT_HERO_SLIDES.map((s) => ({ ...s })));
    setEditingSlideIdx(0);
    setSaveMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    for (let i = 0; i < draftSlides.length; i += 1) {
      const s = draftSlides[i];
      if (!s) continue;
      const imgCheck = validateBannerImageUrl(s.image || '/hero/burger-combo.png');
      if (!imgCheck.valid) {
        setEditingSlideIdx(i);
        setSaveMessage({ text: `بانر ${i + 1}: ${imgCheck.error}`, isError: true });
        return;
      }
      if (s.mobileImage) {
        const mobCheck = validateBannerImageUrl(s.mobileImage);
        if (!mobCheck.valid) {
          setEditingSlideIdx(i);
          setSaveMessage({
            text: `بانر ${i + 1} (صورة الموبايل): ${mobCheck.error}`,
            isError: true,
          });
          return;
        }
      }
      if (s.linkUrl) {
        const linkCheck = validateBannerLinkUrl(s.linkUrl);
        if (!linkCheck.valid) {
          setEditingSlideIdx(i);
          setSaveMessage({ text: `بانر ${i + 1} (الرابط): ${linkCheck.error}`, isError: true });
          return;
        }
      }
    }

    setIsSavingHero(true);
    try {
      const cleaned = normalizeHeroSlides(sortHeroSlides(draftSlides));
      await saveHeroSlides(cleaned);
      const nextActiveIdx = Math.min(editingSlideIdx, cleaned.length - 1);
      onSaved(cleaned, nextActiveIdx);
      setSaveMessage({ text: 'تم حفظ إعدادات وصور البانر بنجاح ✓' });

      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setSaveMessage(null);
        onClose();
      }, 700);
    } catch {
      setSaveMessage({
        text: 'تعذر حفظ التعديلات، يرجى المحاولة مرة أخرى.',
        isError: true,
      });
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
        className="bg-white rounded-[16px] border border-sand shadow-modal w-full max-w-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto text-ink"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand">
          <div>
            <h2 id="hero-banner-editor-title" className="text-[17px] font-extrabold text-ink">
              إدارة شرائح وصور البانر الرئيسي
            </h2>
            <p className="text-[13px] text-ink-muted">
              ارفع صور من جهازك أو أضف روابط صور مباشرة مع معاينة فورية وترتيب مخصص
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
                className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-[13px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  idx === editingSlideIdx
                    ? 'bg-brand text-white'
                    : s.isActive === false
                    ? 'bg-paper text-ink-muted border border-sand line-through'
                    : 'bg-paper text-ink border border-sand hover:bg-sand/40'
                }`}
              >
                <span>بانر {idx + 1}</span>
              </button>
            ))}
            {draftSlides.length < BANNER_LIMITS.MAX_BANNERS && (
              <button
                type="button"
                onClick={handleAddSlide}
                className="min-h-[38px] px-3 py-1.5 rounded-[8px] bg-mint-soft text-brand border border-mint text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة بانر</span>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Live Visual Preview */}
          <div className="rounded-[14px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night p-4 text-paper flex flex-col sm:flex-row items-center justify-between gap-4 overflow-hidden">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="text-[11px] font-bold text-amber/90 flex items-center gap-2">
                <span>معاينة الشريحة {editingSlideIdx + 1}</span>
                {currentDraftSlide.isActive === false && (
                  <span className="px-2 py-0.5 rounded bg-hibiscus text-white">معطّل</span>
                )}
              </div>
              <div className="text-[20px] font-extrabold leading-tight">
                <span>{currentDraftSlide.titlePrefix || 'اطلب أكلك'} </span>
                <span className="text-amber underline decoration-amber/80">
                  {currentDraftSlide.highlight || 'المفضل !'}
                </span>
              </div>
              <div className="text-[13px] text-paper/90 line-clamp-2">
                {currentDraftSlide.subtitle || 'اطلب من أشهر مطاعم ومتاجر فاقوس وتابع طلبك لحظة بلحظة'}
              </div>
            </div>
            <img
              src={currentDraftSlide.image || '/hero/burger-combo.png'}
              alt="معاينة صورة البانر"
              className="w-32 h-24 object-contain shrink-0 rounded-[8px] bg-white/5 p-1"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/hero/burger-combo.png';
              }}
            />
          </div>

          {/* Slide Order & Active Status Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-paper border border-sand">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleUpdateField(
                    editingSlideIdx,
                    'isActive',
                    currentDraftSlide.isActive === false
                  )
                }
                className={`min-h-[36px] px-3 py-1 rounded-[8px] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  currentDraftSlide.isActive === false
                    ? 'bg-hibiscus-light text-hibiscus border border-hibiscus/30'
                    : 'bg-brand-light text-brand border border-brand/30'
                }`}
              >
                {currentDraftSlide.isActive === false ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    <span>البانر معطّل (اضغط للتفعيل)</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    <span>البانر مفعّل</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={editingSlideIdx === 0}
                onClick={() => handleMoveSlide('up')}
                aria-label="تقديم ترتيب البانر"
                className="min-h-[36px] px-2.5 rounded-[8px] bg-white border border-sand text-[12px] font-bold text-ink disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>تقديم</span>
              </button>
              <button
                type="button"
                disabled={editingSlideIdx === draftSlides.length - 1}
                onClick={() => handleMoveSlide('down')}
                aria-label="تأخير ترتيب البانر"
                className="min-h-[36px] px-2.5 rounded-[8px] bg-white border border-sand text-[12px] font-bold text-ink disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>تأخير</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                العنوان الرئيسي *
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
                الكلمة المميزة *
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
              النص الفرعي / الوصف *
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
                نص الزر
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
                رابط عند الضغط (اختياري)
              </label>
              <input
                type="text"
                dir="ltr"
                value={currentDraftSlide.linkUrl || ''}
                onChange={(e) => handleUpdateField(editingSlideIdx, 'linkUrl', e.target.value)}
                placeholder="/offers أو https://..."
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[13px] text-ink text-right"
              />
            </div>
          </div>

          {/* Image Source Selection: Upload vs URL */}
          <div className="p-3.5 rounded-[12px] bg-paper border border-sand space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-ink">صورة البانر (كمبيوتر وموبايل)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setImageMode('upload')}
                  className={`min-h-[34px] px-3 rounded-[8px] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    imageMode === 'upload'
                      ? 'bg-brand text-white'
                      : 'bg-white border border-sand text-ink'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع صورة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('url')}
                  className={`min-h-[34px] px-3 rounded-[8px] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    imageMode === 'url'
                      ? 'bg-brand text-white'
                      : 'bg-white border border-sand text-ink'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>رابط مباشر URL</span>
                </button>
              </div>
            </div>

            {imageMode === 'upload' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-[10px] bg-white border border-dashed border-brand/50 hover:bg-brand-light/40 text-center cursor-pointer">
                  <Upload className="w-5 h-5 text-brand" />
                  <span className="text-[13px] font-bold text-ink">
                    {uploadingTarget === 'desktop'
                      ? 'جاري رفع صورة الديسكتوب...'
                      : 'رفع صورة الديسكتوب الرئيسية'}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    JPG / PNG / WEBP / AVIF (حد أقصى 5 MB)
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
                    disabled={Boolean(uploadingTarget)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleUploadFile(f, 'desktop');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>

                <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-[10px] bg-white border border-dashed border-sand hover:bg-brand-light/40 text-center cursor-pointer">
                  <Upload className="w-5 h-5 text-ink-muted" />
                  <span className="text-[13px] font-bold text-ink">
                    {uploadingTarget === 'mobile'
                      ? 'جاري رفع صورة الموبايل...'
                      : 'صورة مخصصة للموبايل (اختياري)'}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {currentDraftSlide.mobileImage
                      ? 'تم تعيين صورة للموبايل ✓'
                      : 'تستخدم صورة الديسكتوب تلقائياً إذا لم تُحدد'}
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
                    disabled={Boolean(uploadingTarget)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleUploadFile(f, 'mobile');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-bold text-ink-secondary mb-1">
                    رابط الصورة للكمبيوتر *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={currentDraftSlide.image || ''}
                    onChange={(e) => handleUpdateField(editingSlideIdx, 'image', e.target.value)}
                    placeholder="https://... أو /hero/burger-combo.png"
                    className="w-full min-h-[40px] bg-white border border-sand rounded-[8px] px-3 py-1.5 text-[13px] text-ink text-right"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-bold text-ink-secondary mb-1">
                    رابط صورة الموبايل (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={currentDraftSlide.mobileImage || ''}
                    onChange={(e) =>
                      handleUpdateField(editingSlideIdx, 'mobileImage', e.target.value)
                    }
                    placeholder="https://..."
                    className="w-full min-h-[40px] bg-white border border-sand rounded-[8px] px-3 py-1.5 text-[13px] text-ink text-right"
                  />
                </div>
              </div>
            )}
          </div>

          {saveMessage && (
            <p
              role={saveMessage.isError ? 'alert' : 'status'}
              className={`text-[13px] font-bold ${
                saveMessage.isError ? 'text-hibiscus' : 'text-brand'
              }`}
            >
              {saveMessage.text}
            </p>
          )}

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
                disabled={isSavingHero || Boolean(uploadingTarget)}
                className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold disabled:opacity-50 cursor-pointer"
              >
                {isSavingHero ? 'جاري الحفظ...' : 'حفظ البانرات'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
