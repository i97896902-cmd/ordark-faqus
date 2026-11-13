import React from 'react';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { Store as StoreType } from '../../../types';
import { CATEGORY_OPTIONS } from '../adminConstants';
import { STORE_PREDEFINED_TAGS } from '../../../config/homeCategories';
import { useAdminCatalog } from '../hooks/useAdminCatalog';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

interface StoreFormDrawerProps {
  catalog: ReturnType<typeof useAdminCatalog>;
}

export const StoreFormDrawer: React.FC<StoreFormDrawerProps> = ({ catalog }) => {
  const storeDrawerRef = useDialogAccessibility(
    catalog.showStoreDrawer,
    () => catalog.setShowStoreDrawer(false)
  );

  if (!catalog.showStoreDrawer) return null;

  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex justify-end">
      <div
        ref={storeDrawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-drawer-title"
        className="bg-white w-full max-w-lg h-full overflow-y-auto p-5 border-r border-sand shadow-modal flex flex-col justify-between"
      >
        <form onSubmit={catalog.handleSaveStore} className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-sand">
            <h3 id="store-drawer-title" className="text-[20px] font-bold text-ink">
              {catalog.editingStore ? 'تعديل بيانات المتجر' : 'إضافة متجر جديد'}
            </h3>
            <button
              type="button"
              onClick={() => catalog.setShowStoreDrawer(false)}
              aria-label="إغلاق نافذة المتجر"
              className="min-w-[44px] min-h-[44px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                اسم المتجر *
              </label>
              <input
                type="text"
                value={catalog.storeName}
                onChange={(e) => {
                  catalog.setStoreName(e.target.value);
                  if (catalog.storeErrors.name) {
                    catalog.setStoreErrors((prev) => ({ ...prev, name: '' }));
                  }
                }}
                placeholder="مثال: مشويات الشرقاوي"
                className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none ${
                  catalog.storeErrors.name
                    ? 'border-hibiscus focus:border-hibiscus'
                    : 'border-sand focus:border-brand'
                }`}
              />
              {catalog.storeErrors.name && (
                <p className="text-[13px] font-bold text-hibiscus mt-1">
                  {catalog.storeErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  القسم *
                </label>
                <select
                  value={catalog.storeCategory}
                  onChange={(e) =>
                    catalog.setStoreCategory(e.target.value as StoreType['category'])
                  }
                  className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink focus:outline-none focus:border-brand"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.labelAr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                  رسوم التوصيل (ج.م) *
                </label>
                <input
                  type="number"
                  min="0"
                  value={catalog.storeDeliveryFee}
                  onChange={(e) => catalog.setStoreDeliveryFee(e.target.value)}
                  className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none ${
                    catalog.storeErrors.deliveryFee
                      ? 'border-hibiscus'
                      : 'border-sand focus:border-brand'
                  }`}
                />
                {catalog.storeErrors.deliveryFee && (
                  <p className="text-[13px] font-bold text-hibiscus mt-1">
                    {catalog.storeErrors.deliveryFee}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                وصف مختصر
              </label>
              <input
                type="text"
                value={catalog.storeDesc}
                onChange={(e) => catalog.setStoreDesc(e.target.value)}
                placeholder="مثال: مشويات طازجة على الفحم يومياً"
                className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-ink-secondary mb-1.5">
                وسوم التصنيف السريع (تظهر في مربعات تصفح الأقسام)
              </label>
              <div className="flex flex-wrap gap-2">
                {STORE_PREDEFINED_TAGS.map((tag) => {
                  const isSelected = catalog.storeTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => catalog.handleToggleStoreTag(tag)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-[13px] font-bold border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-brand text-paper border-brand'
                          : 'bg-tile text-ink border-sand hover:bg-mint-soft'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border border-sand rounded-[14px] overflow-hidden">
            <button
              type="button"
              onClick={() => catalog.setShowStoreAdvanced((prev) => !prev)}
              className="w-full min-h-[44px] px-4 py-2.5 bg-paper flex items-center justify-between text-[13px] font-bold text-ink-secondary hover:text-ink"
            >
              <span>خيارات إضافية (الهاتف، العنوان، المواعيد، الصور)</span>
              {catalog.showStoreAdvanced ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {catalog.showStoreAdvanced && (
              <div className="p-4 space-y-3 bg-white border-t border-sand">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                      زمن التوصيل (دقيقة)
                    </label>
                    <input
                      type="number"
                      min="5"
                      value={catalog.storeDeliveryTime}
                      onChange={(e) => catalog.setStoreDeliveryTime(e.target.value)}
                      className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                      الحد الأدنى للطلب (ج.م)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={catalog.storeMinOrder}
                      onChange={(e) => catalog.setStoreMinOrder(e.target.value)}
                      className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    رقم هاتف المتجر
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={catalog.storePhone}
                    onChange={(e) => catalog.setStorePhone(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink text-right"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    العنوان في فاقوس
                  </label>
                  <input
                    type="text"
                    value={catalog.storeAddress}
                    onChange={(e) => catalog.setStoreAddress(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    مواعيد العمل
                  </label>
                  <input
                    type="text"
                    value={catalog.storeHours}
                    onChange={(e) => catalog.setStoreHours(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    رابط شعار المتجر (Logo URL)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={catalog.storeLogo}
                    onChange={(e) => catalog.setStoreLogo(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[13px] text-ink"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    رابط صورة الغلاف (Cover URL)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={catalog.storeCover}
                    onChange={(e) => catalog.setStoreCover(e.target.value)}
                    className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[13px] text-ink"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-sand flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => catalog.setShowStoreDrawer(false)}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={catalog.isSubmittingStore}
              className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold disabled:opacity-50"
            >
              {catalog.isSubmittingStore
                ? 'جاري الحفظ...'
                : catalog.editingStore
                ? 'حفظ تعديلات المتجر'
                : 'إضافة المتجر'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
