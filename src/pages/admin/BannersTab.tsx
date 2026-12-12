import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Upload,
  Link2,
  ExternalLink,
  CheckCircle2,
  Edit3,
  RotateCcw,
} from 'lucide-react';
import { HeroSlideConfig } from '../../types';
import {
  DEFAULT_HERO_SLIDES,
  createDefaultHeroSlide,
  normalizeHeroSlides,
  saveHeroSlides,
} from '../../services/adminService';
import {
  deleteBannerStorageAsset,
  moveHeroSlideOrder,
  normalizeBannerImageUrl,
  sortHeroSlides,
  uploadBannerImage,
  validateBannerImageUrl,
  validateBannerLinkUrl,
} from '../../services/bannerService';
import { BANNER_LIMITS } from '../../../shared';
import { recordAdminActivity } from './adminConstants';

interface BannersTabProps {
  initialSlides: HeroSlideConfig[];
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
  onSavedSlides: (slides: HeroSlideConfig[]) => void;
}

export const BannersTab: React.FC<BannersTabProps> = ({
  initialSlides,
  actorName,
  onNotify,
  onActivityLogged,
  onSavedSlides,
}) => {
  const [slides, setSlides] = useState<HeroSlideConfig[]>(() =>
    sortHeroSlides(initialSlides.length > 0 ? initialSlides : DEFAULT_HERO_SLIDES)
  );
  const [editingSlide, setEditingSlide] = useState<HeroSlideConfig | null>(null);
  const [imageSourceTab, setImageSourceTab] = useState<'upload' | 'url'>('url');
  const [uploadingVariant, setUploadingVariant] = useState<'desktop' | 'mobile' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewFailedUrl, setPreviewFailedUrl] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  useEffect(() => {
    setSlides(sortHeroSlides(initialSlides.length > 0 ? initialSlides : DEFAULT_HERO_SLIDES));
  }, [initialSlides]);

  const persistSlidesList = async (
    nextSlides: HeroSlideConfig[],
    activityAction: string,
    activityTarget: string,
    successToast: string
  ): Promise<boolean> => {
    setSavingAll(true);
    try {
      const cleaned = normalizeHeroSlides(sortHeroSlides(nextSlides));
      await saveHeroSlides(cleaned);
      setSlides(cleaned);
      onSavedSlides(cleaned);
      recordAdminActivity(activityAction, activityTarget || 'بانر صورة', actorName);
      onActivityLogged();
      onNotify(successToast, 'success');
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر حفظ البانرات في قاعدة البيانات.';
      setFormError(msg);
      onNotify(msg, 'error');
      return false;
    } finally {
      setSavingAll(false);
    }
  };

  const handleOpenNew = () => {
    if (slides.length >= BANNER_LIMITS.MAX_BANNERS) {
      onNotify(`الحد الأقصى للبانرات هو ${BANNER_LIMITS.MAX_BANNERS} بانر.`, 'error');
      return;
    }
    setFormError(null);
    setPreviewFailedUrl(null);
    setImageSourceTab('url');
    setEditingSlide(createDefaultHeroSlide(slides.length + 1));
  };

  const handleOpenEdit = (slide: HeroSlideConfig) => {
    setFormError(null);
    setPreviewFailedUrl(null);
    setImageSourceTab(slide.storagePath ? 'upload' : 'url');
    setEditingSlide({ ...slide });
  };

  const handleFileUpload = async (
    file: File | undefined,
    variant: 'desktop' | 'mobile'
  ) => {
    if (!file || !editingSlide) return;
    setFormError(null);
    setUploadingVariant(variant);
    try {
      const oldPath =
        variant === 'desktop' ? editingSlide.storagePath : editingSlide.mobileStoragePath;
      const result = await uploadBannerImage(file, editingSlide.id, variant);
      setEditingSlide((prev) =>
        prev
          ? {
              ...prev,
              ...(variant === 'desktop'
                ? { image: result.downloadUrl, storagePath: result.storagePath }
                : { mobileImage: result.downloadUrl, mobileStoragePath: result.storagePath }),
            }
          : null
      );
      if (oldPath && oldPath !== result.storagePath) {
        void deleteBannerStorageAsset(oldPath);
      }
      onNotify(
        variant === 'desktop'
          ? 'تم رفع صورة البانر الرئيسية بنجاح'
          : 'تم رفع صورة الموبايل بنجاح',
        'success'
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'تعذر رفع الصورة، تحقق من الامتداد والحجم.'
      );
    } finally {
      setUploadingVariant(null);
    }
  };

  const handleSaveEditorSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlide) return;
    setFormError(null);

    const imgCheck = validateBannerImageUrl(editingSlide.image || '');
    if (!imgCheck.valid) {
      setFormError(imgCheck.error || 'رابط صورة الديسكتوب غير صالح.');
      return;
    }

    let normalizedMobile: string | undefined;
    if (editingSlide.mobileImage?.trim()) {
      const mobileCheck = validateBannerImageUrl(editingSlide.mobileImage);
      if (!mobileCheck.valid) {
        setFormError(`صورة الموبايل: ${mobileCheck.error}`);
        return;
      }
      normalizedMobile = mobileCheck.normalizedUrl || editingSlide.mobileImage.trim();
    }

    if (editingSlide.linkUrl?.trim()) {
      const linkCheck = validateBannerLinkUrl(editingSlide.linkUrl);
      if (!linkCheck.valid) {
        setFormError(linkCheck.error || 'الرابط غير صالح.');
        return;
      }
    }

    const slideToSave: HeroSlideConfig = {
      ...editingSlide,
      image: imgCheck.normalizedUrl || (editingSlide.image || '').trim(),
      ...(normalizedMobile ? { mobileImage: normalizedMobile } : { mobileImage: undefined }),
    };

    const exists = slides.some((s) => s.id === slideToSave.id);
    const nextList = exists
      ? slides.map((s) => (s.id === slideToSave.id ? slideToSave : s))
      : [...slides, slideToSave];

    const ok = await persistSlidesList(
      nextList,
      exists ? 'تعديل بانر رئيسي' : 'إضافة بانر رئيسي جديد',
      `${slideToSave.titlePrefix} ${slideToSave.highlight}`.trim() || 'بانر صورة',
      exists ? 'تم تحديث البانر بنجاح' : 'تمت إضافة البانر الجديد بنجاح'
    );
    if (ok) {
      setEditingSlide(null);
    }
  };

  const handleDelete = async (slide: HeroSlideConfig) => {
    if (slides.length <= 1) {
      onNotify('يجب الإبقاء على بانر واحد على الأقل في الواجهة الرئيسية.', 'error');
      return;
    }
    if (slide.storagePath) void deleteBannerStorageAsset(slide.storagePath);
    if (slide.mobileStoragePath) void deleteBannerStorageAsset(slide.mobileStoragePath);

    const remaining = slides
      .filter((s) => s.id !== slide.id)
      .map((s, idx) => ({ ...s, order: idx + 1 }));

    await persistSlidesList(
      remaining,
      'حذف بانر رئيسي',
      `${slide.titlePrefix} ${slide.highlight}`.trim() || 'بانر صورة',
      'تم حذف البانر بنجاح'
    );
  };

  const handleToggleActive = async (slide: HeroSlideConfig) => {
    const nextActive = slide.isActive === false;
    const nextList = slides.map((s) =>
      s.id === slide.id ? { ...s, isActive: nextActive } : s
    );
    await persistSlidesList(
      nextList,
      nextActive ? 'تفعيل بانر رئيسي' : 'تعطيل بانر رئيسي',
      `${slide.titlePrefix} ${slide.highlight}`.trim() || 'بانر صورة',
      nextActive ? 'تم تفعيل البانر للعملاء' : 'تم إيقاف ظهور البانر'
    );
  };

  const handleMove = async (slide: HeroSlideConfig, direction: 'up' | 'down') => {
    const reordered = moveHeroSlideOrder(slides, slide.id, direction);
    await persistSlidesList(
      reordered,
      'إعادة ترتيب البانرات',
      `${slide.titlePrefix} ${slide.highlight}`.trim() || 'بانر صورة',
      'تم تحديث ترتيب ظهور البانرات'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-extrabold text-[#17231E] flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[#0B6B4C]" />
            <span>إدارة البانرات والصور الرئيسية ({slides.length})</span>
          </h2>
          <p className="text-[13px] text-[#6C7C74] mt-0.5">
            تغيير الصور بالرفع المباشر أو عبر رابط URL، مع الترتيب والتفعيل والتعطيل الفوري بدون إعادة نشر
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={savingAll}
            onClick={() =>
              persistSlidesList(
                DEFAULT_HERO_SLIDES,
                'استعادة البانرات الافتراضية',
                'البانرات',
                'تمت استعادة البانرات الافتراضية بنجاح'
              )
            }
            className="min-h-[42px] px-3.5 py-2 rounded-[10px] bg-[#F3F5F4] hover:bg-[#E6EBE8] text-[#4A5A52] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>استعادة الافتراضي</span>
          </button>

          <button
            type="button"
            disabled={savingAll}
            onClick={handleOpenNew}
            className="min-h-[42px] px-4 py-2 rounded-[10px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة بانر جديد</span>
          </button>
        </div>
      </div>

      {/* Editor Panel */}
      {editingSlide && (
        <form
          onSubmit={handleSaveEditorSlide}
          className="bg-white rounded-[16px] border-2 border-[#0B6B4C]/40 p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6EBE8]">
            <h3 className="text-[16px] font-extrabold text-[#17231E]">
              {slides.some((s) => s.id === editingSlide.id)
                ? 'تعديل البانر'
                : 'إضافة بانر جديد'}
            </h3>
            <button
              type="button"
              onClick={() => setEditingSlide(null)}
              className="text-[13px] font-bold text-[#6C7C74] hover:text-[#17231E] cursor-pointer"
            >
              إلغاء
            </button>
          </div>

          {/* Live Responsive Preview */}
          {(() => {
            const rawPreview = normalizeBannerImageUrl(editingSlide.image || '');
            const previewSrc =
              rawPreview && rawPreview !== '/hero/burger-combo.png'
                ? rawPreview
                : '/hero/default-banner.jpg';
            const isPreviewBroken = previewFailedUrl === previewSrc;
            const showOverlay = editingSlide.showOverlayText === true;

            return (
              <div className="rounded-[14px] overflow-hidden border border-[#E6EBE8] bg-[#F3F5F4]">
                {!showOverlay ? (
                  <div className="relative w-full h-40 sm:h-48">
                    <img
                      key={previewSrc}
                      src={isPreviewBroken ? '/hero/default-banner.jpg' : previewSrc}
                      alt="معاينة البانر الكامل"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center block"
                      onLoad={() => {
                        if (previewFailedUrl === previewSrc) setPreviewFailedUrl(null);
                      }}
                      onError={() => {
                        setPreviewFailedUrl(previewSrc);
                      }}
                    />
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#17231E]/75 text-white text-[11px] font-bold">
                      معاينة مباشرة للعميل (صورة كاملة)
                    </span>
                    {editingSlide.mobileImage && (
                      <div className="absolute bottom-2.5 left-2.5 bg-white/90 rounded-[8px] p-1 shadow border border-[#DDE3DC] text-center">
                        <img
                          key={normalizeBannerImageUrl(editingSlide.mobileImage)}
                          src={normalizeBannerImageUrl(editingSlide.mobileImage)}
                          alt="معاينة الموبايل"
                          referrerPolicy="no-referrer"
                          className="w-12 h-14 object-cover rounded-[5px]"
                        />
                        <span className="text-[10px] font-bold text-[#17231E] block">موبايل</span>
                      </div>
                    )}
                    {isPreviewBroken && (
                      <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded bg-[#C82333] text-white text-[11px] font-bold">
                        تعذر تحميل الرابط
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night p-4 text-paper flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-0">
                      <span className="text-[11px] font-bold text-amber">معاينة مباشرة للعميل</span>
                      <div className="text-[20px] font-extrabold">
                        <span>{editingSlide.titlePrefix || 'اطلب أكلك'} </span>
                        <span className="text-amber">{editingSlide.highlight || 'المفضل !'}</span>
                      </div>
                      <p className="text-[13px] text-paper/90 line-clamp-2">
                        {editingSlide.subtitle || 'وصف العرض أو الرسالة الترويجية'}
                      </p>
                      <span className="inline-block mt-1 px-4 py-1 rounded-full bg-amber text-brand-deep text-[12px] font-extrabold">
                        {editingSlide.ctaLabel || 'اطلب الآن'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-center">
                        <img
                          key={previewSrc}
                          src={isPreviewBroken ? '/hero/default-banner.jpg' : previewSrc}
                          alt="معاينة الكمبيوتر"
                          referrerPolicy="no-referrer"
                          className="w-32 h-24 object-contain rounded-[8px] bg-white/10 p-1"
                          onLoad={() => {
                            if (previewFailedUrl === previewSrc) setPreviewFailedUrl(null);
                          }}
                          onError={() => {
                            setPreviewFailedUrl(previewSrc);
                          }}
                        />
                        <span className="text-[11px] text-paper/80 block mt-1">
                          {isPreviewBroken ? 'تعذر تحميل الرابط' : 'كمبيوتر'}
                        </span>
                      </div>
                      {editingSlide.mobileImage && (
                        <div className="text-center">
                          <img
                            key={normalizeBannerImageUrl(editingSlide.mobileImage)}
                            src={normalizeBannerImageUrl(editingSlide.mobileImage)}
                            alt="معاينة الموبايل"
                            referrerPolicy="no-referrer"
                            className="w-20 h-24 object-contain rounded-[8px] bg-white/10 p-1"
                          />
                          <span className="text-[11px] text-paper/80 block mt-1">موبايل</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Image Upload or Direct URL */}
          <div className="p-4 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-[#17231E]">
                طريقة إضافة صورة البانر:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setImageSourceTab('upload')}
                  className={`min-h-[36px] px-3 rounded-[8px] text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    imageSourceTab === 'upload'
                      ? 'bg-[#0B6B4C] text-white'
                      : 'bg-white border border-[#DDE3DC] text-[#394A42]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image (رفع من الجهاز)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageSourceTab('url')}
                  className={`min-h-[36px] px-3 rounded-[8px] text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    imageSourceTab === 'url'
                      ? 'bg-[#0B6B4C] text-white'
                      : 'bg-white border border-[#DDE3DC] text-[#394A42]'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Image URL (رابط مباشر)</span>
                </button>
              </div>
            </div>

            {imageSourceTab === 'upload' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-[10px] bg-white border border-dashed border-[#0B6B4C] hover:bg-[#E8F5EF]/50 cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-[#0B6B4C]" />
                  <span className="text-[13px] font-bold text-[#17231E]">
                    {uploadingVariant === 'desktop'
                      ? 'جاري الرفع والتحويل إلى WebP...'
                      : 'رفع صورة الكمبيوتر (Desktop)'}
                  </span>
                  <span className="text-[11px] text-[#6C7C74]">
                    الامتدادات: JPG, PNG, WEBP, AVIF — حد أقصى 5 MB
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
                    disabled={Boolean(uploadingVariant)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleFileUpload(f, 'desktop');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>

                <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-[10px] bg-white border border-dashed border-[#CBD5E1] hover:bg-[#E8F5EF]/40 cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-[#6C7C74]" />
                  <span className="text-[13px] font-bold text-[#17231E]">
                    {uploadingVariant === 'mobile'
                      ? 'جاري رفع صورة الموبايل...'
                      : 'رفع صورة الموبايل (اختياري)'}
                  </span>
                  <span className="text-[11px] text-[#6C7C74]">
                    مقاس مثالي للهواتف دون قص أو تشويه
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
                    disabled={Boolean(uploadingVariant)}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleFileUpload(f, 'mobile');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      رابط صورة البانر المباشر للكمبيوتر (HTTPS) *
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={editingSlide.image || ''}
                      onChange={(e) => {
                        setPreviewFailedUrl(null);
                        setEditingSlide((prev) =>
                          prev ? { ...prev, image: e.target.value, storagePath: undefined } : null
                        );
                      }}
                      onBlur={(e) => {
                        const normalized = normalizeBannerImageUrl(e.target.value);
                        if (normalized && normalized !== e.target.value) {
                          setEditingSlide((prev) =>
                            prev ? { ...prev, image: normalized } : null
                          );
                        }
                      }}
                      placeholder="https://example.com/banner.webp"
                      className="w-full min-h-[42px] bg-white border border-[#DDE3DC] rounded-[10px] px-3 text-[13px] text-ink text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      رابط صورة الموبايل (اختياري)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={editingSlide.mobileImage || ''}
                      onChange={(e) =>
                        setEditingSlide((prev) =>
                          prev
                            ? {
                                ...prev,
                                mobileImage: e.target.value,
                                mobileStoragePath: undefined,
                              }
                            : null
                        )
                      }
                      onBlur={(e) => {
                        const normalized = normalizeBannerImageUrl(e.target.value);
                        if (normalized && normalized !== e.target.value) {
                          setEditingSlide((prev) =>
                            prev ? { ...prev, mobileImage: normalized } : null
                          );
                        }
                      }}
                      placeholder="https://example.com/banner-mobile.webp"
                      className="w-full min-h-[42px] bg-white border border-[#DDE3DC] rounded-[10px] px-3 text-[13px] text-ink text-right"
                    />
                  </div>
                </div>
                {previewFailedUrl &&
                  previewFailedUrl === normalizeBannerImageUrl(editingSlide.image || '') && (
                    <p className="text-[12px] font-bold text-[#B45309] bg-[#FEF6E6] border border-[#FCD34D]/50 rounded-[8px] px-3 py-2">
                      تنبيه: المتصفح لم يتمكن من تحميل هذا الرابط كصورة. تأكد أنه رابط مباشر للصورة (ينتهي بـ .jpg / .png / .webp) أو رابط مشاركة عام على Google Drive وليس رابط صفحة ويب.
                    </p>
                  )}
                <p className="text-[11px] text-[#6C7C74]">
                  يدعم روابط الصور المباشرة (`https://...`) بالإضافة لروابط المشاركة العامة من Google Drive و Dropbox و GitHub تلقائياً.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-bold text-[#394A42] mb-1">
                رابط الانتقال عند الضغط على البانر (اختياري)
              </label>
              <input
                type="text"
                dir="ltr"
                value={editingSlide.linkUrl || ''}
                onChange={(e) =>
                  setEditingSlide((prev) =>
                    prev ? { ...prev, linkUrl: e.target.value } : null
                  )
                }
                placeholder="/offers أو https://..."
                className="w-full min-h-[42px] bg-[#F8FAF9] border border-[#DDE3DC] rounded-[10px] px-3.5 text-[13px] text-ink text-right"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-[#394A42] mb-1">
                ترتيب الظهور
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={editingSlide.order ?? 1}
                onChange={(e) =>
                  setEditingSlide((prev) =>
                    prev ? { ...prev, order: Number(e.target.value) || 1 } : null
                  )
                }
                className="w-full min-h-[42px] bg-[#F8FAF9] border border-[#DDE3DC] rounded-[10px] px-3.5 text-[14px] font-mono font-bold text-ink"
              />
            </div>
          </div>

          {/* Optional Text Overlay Section */}
          <div className="p-4 rounded-[12px] bg-[#F8FAF9] border border-[#E6EBE8] space-y-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(editingSlide.showOverlayText)}
                onChange={(e) =>
                  setEditingSlide((prev) =>
                    prev ? { ...prev, showOverlayText: e.target.checked } : null
                  )
                }
                className="w-4 h-4 accent-[#0B6B4C]"
              />
              <span className="text-[13px] font-bold text-[#17231E]">
                إظهار عنوان وزر فوق صورة البانر (اختياري — اتركه مغلقاً لعرض الصورة فقط)
              </span>
            </label>

            {editingSlide.showOverlayText && (
              <div className="space-y-3 pt-2 border-t border-[#E6EBE8]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      العنوان الرئيسي
                    </label>
                    <input
                      type="text"
                      value={editingSlide.titlePrefix}
                      onChange={(e) =>
                        setEditingSlide((prev) =>
                          prev ? { ...prev, titlePrefix: e.target.value } : null
                        )
                      }
                      placeholder="مثال: اطلب أكلك"
                      className="w-full min-h-[40px] bg-white border border-[#DDE3DC] rounded-[10px] px-3.5 text-[14px] font-bold text-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      الكلمة المميزة
                    </label>
                    <input
                      type="text"
                      value={editingSlide.highlight}
                      onChange={(e) =>
                        setEditingSlide((prev) =>
                          prev ? { ...prev, highlight: e.target.value } : null
                        )
                      }
                      placeholder="مثال: المفضل !"
                      className="w-full min-h-[40px] bg-white border border-[#DDE3DC] rounded-[10px] px-3.5 text-[14px] font-bold text-ink"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      النص الفرعي / الوصف
                    </label>
                    <input
                      type="text"
                      value={editingSlide.subtitle}
                      onChange={(e) =>
                        setEditingSlide((prev) =>
                          prev ? { ...prev, subtitle: e.target.value } : null
                        )
                      }
                      placeholder="وصف مختصر..."
                      className="w-full min-h-[40px] bg-white border border-[#DDE3DC] rounded-[10px] px-3.5 text-[13px] text-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-bold text-[#394A42] mb-1">
                      نص الزر
                    </label>
                    <input
                      type="text"
                      value={editingSlide.ctaLabel}
                      onChange={(e) =>
                        setEditingSlide((prev) =>
                          prev ? { ...prev, ctaLabel: e.target.value } : null
                        )
                      }
                      placeholder="مثال: اطلب الآن"
                      className="w-full min-h-[40px] bg-white border border-[#DDE3DC] rounded-[10px] px-3.5 text-[13px] font-bold text-ink"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-[10px] bg-[#FDF0F1] border border-[#F3D1D5] text-[13px] font-bold text-[#C82333] space-y-2 leading-relaxed"
            >
              <p>{formError}</p>
              {formError.includes('Image URL') && imageSourceTab !== 'url' && (
                <button
                  type="button"
                  onClick={() => {
                    setImageSourceTab('url');
                    setFormError(null);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-[8px] bg-white border border-[#F3D1D5] text-[#0B6B4C] text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F8FAF9]"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>التبديل إلى إضافة رابط مباشر (Image URL)</span>
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSlide(null)}
              className="min-h-[42px] px-4 rounded-[10px] bg-[#F3F5F4] text-[#4A5A52] text-[13px] font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={savingAll || Boolean(uploadingVariant)}
              className="min-h-[42px] px-5 rounded-[10px] bg-[#0B6B4C] hover:bg-[#064E3B] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{savingAll ? 'جاري الحفظ...' : 'حفظ البانر'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Banners List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {slides.map((slide, idx) => {
          const isActive = slide.isActive !== false;
          const rawImg = normalizeBannerImageUrl(slide.image || '');
          const imgSrc =
            rawImg && rawImg !== '/hero/burger-combo.png'
              ? rawImg
              : '/hero/default-banner.jpg';
          const isImageOnly = slide.showOverlayText !== true;
          const headingText = `${slide.titlePrefix || ''} ${slide.highlight || ''}`.trim() || `بانر صورة #${idx + 1}`;
          return (
            <article
              key={slide.id}
              className={`bg-white rounded-[16px] border overflow-hidden flex flex-col justify-between ${
                isActive ? 'border-[#E6EBE8]' : 'border-[#F3D1D5] opacity-80'
              }`}
            >
              <div>
                <div className="relative w-full h-36 bg-[#F3F5F4] border-b border-[#EFF2F0]">
                  <img
                    key={imgSrc}
                    src={imgSrc}
                    alt={headingText}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${
                      isImageOnly
                        ? 'object-cover object-center'
                        : 'object-contain bg-[#064E3B] p-2'
                    }`}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/hero/default-banner.jpg';
                    }}
                  />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-mono font-bold bg-[#17231E]/80 text-white px-2 py-0.5 rounded-[6px]">
                      #{idx + 1}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-[6px] ${
                        isActive
                          ? 'bg-[#E8F5EF] text-[#0B6B4C]'
                          : 'bg-[#FDF0F1] text-[#C82333]'
                      }`}
                    >
                      {isActive ? 'مفعّل' : 'معطّل'}
                    </span>
                    <span className="text-[11px] font-bold bg-white/90 text-[#17231E] px-2 py-0.5 rounded-[6px]">
                      {isImageOnly ? 'صورة كاملة' : 'صورة + نص'}
                    </span>
                    {slide.mobileImage && (
                      <span className="text-[11px] font-bold bg-[#FEF6E6] text-[#B45309] px-2 py-0.5 rounded-[6px]">
                        صورة موبايل
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-1">
                  <h3 className="text-[15px] font-extrabold text-[#17231E] truncate">
                    {slide.titlePrefix || slide.highlight ? (
                      <>
                        {slide.titlePrefix}{' '}
                        <span className="text-[#0B6B4C]">{slide.highlight}</span>
                      </>
                    ) : (
                      <span>{headingText}</span>
                    )}
                  </h3>
                  {slide.subtitle && (
                    <p className="text-[13px] text-[#5C6D65] line-clamp-2">{slide.subtitle}</p>
                  )}
                  {slide.linkUrl && (
                    <div
                      className="text-[12px] text-[#0B6B4C] font-mono flex items-center gap-1 truncate"
                      dir="ltr"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{slide.linkUrl}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-[#EFF2F0] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={savingAll || idx === 0}
                    onClick={() => handleMove(slide, 'up')}
                    aria-label="تقديم البانر"
                    className="min-h-[36px] min-w-[36px] rounded-[8px] bg-[#F3F5F4] hover:bg-[#E6EBE8] text-ink flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={savingAll || idx === slides.length - 1}
                    onClick={() => handleMove(slide, 'down')}
                    aria-label="تأخير البانر"
                    className="min-h-[36px] min-w-[36px] rounded-[8px] bg-[#F3F5F4] hover:bg-[#E6EBE8] text-ink flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={savingAll}
                    onClick={() => handleToggleActive(slide)}
                    className={`min-h-[36px] px-2.5 rounded-[8px] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      isActive
                        ? 'bg-[#F3F5F4] text-[#4A5A52] hover:bg-[#E6EBE8]'
                        : 'bg-[#E8F5EF] text-[#0B6B4C]'
                    }`}
                  >
                    {isActive ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>تعطيل</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>تفعيل</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingAll}
                    onClick={() => handleOpenEdit(slide)}
                    className="min-h-[36px] px-3 rounded-[8px] bg-[#E8F5EF] text-[#0B6B4C] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingAll || slides.length <= 1}
                    onClick={() => handleDelete(slide)}
                    className="min-h-[36px] px-2.5 rounded-[8px] bg-[#FDF0F1] text-[#C82333] text-[12px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

export default BannersTab;
