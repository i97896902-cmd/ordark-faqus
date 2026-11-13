import React from 'react';
import {
  X,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  EyeOff,
} from 'lucide-react';
import { useAdminCatalog } from '../hooks/useAdminCatalog';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

interface ProductFormAndDeleteModalProps {
  catalog: ReturnType<typeof useAdminCatalog>;
}

export const ProductFormAndDeleteModal: React.FC<ProductFormAndDeleteModalProps> = ({
  catalog,
}) => {
  const productDrawerRef = useDialogAccessibility(
    catalog.showProductDrawer,
    () => catalog.setShowProductDrawer(false)
  );
  const deleteModalRef = useDialogAccessibility(
    Boolean(catalog.deleteTarget),
    () => catalog.setDeleteTarget(null)
  );

  return (
    <>
      {/* Add / Edit Product Drawer Modal */}
      {catalog.showProductDrawer && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex justify-end">
          <div
            ref={productDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-drawer-title"
            className="bg-white w-full max-w-lg h-full overflow-y-auto p-5 border-r border-sand shadow-modal flex flex-col justify-between"
          >
            <form onSubmit={catalog.handleSaveProduct} className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-sand">
                <h3 id="product-drawer-title" className="text-[20px] font-bold text-ink">
                  {catalog.editingProduct ? 'تعديل بيانات الصنف' : 'إضافة صنف جديد'}
                </h3>
                <button
                  type="button"
                  onClick={() => catalog.setShowProductDrawer(false)}
                  aria-label="إغلاق نافذة الصنف"
                  className="min-w-[44px] min-h-[44px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                    اسم الصنف *
                  </label>
                  <input
                    type="text"
                    value={catalog.prodName}
                    onChange={(e) => {
                      catalog.setProdName(e.target.value);
                      if (catalog.productErrors.name) {
                        catalog.setProductErrors((prev) => ({ ...prev, name: '' }));
                      }
                    }}
                    placeholder="مثال: وجبة نصف فرخة مشوية"
                    className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none ${
                      catalog.productErrors.name
                        ? 'border-hibiscus'
                        : 'border-sand focus:border-brand'
                    }`}
                  />
                  {catalog.productErrors.name && (
                    <p className="text-[13px] font-bold text-hibiscus mt-1">
                      {catalog.productErrors.name}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                      السعر (ج.م) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={catalog.prodPrice}
                      onChange={(e) => {
                        catalog.setProdPrice(e.target.value);
                        if (catalog.productErrors.price) {
                          catalog.setProductErrors((prev) => ({ ...prev, price: '' }));
                        }
                      }}
                      placeholder="120"
                      className={`w-full min-h-[44px] bg-paper border rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none ${
                        catalog.productErrors.price
                          ? 'border-hibiscus'
                          : 'border-sand focus:border-brand'
                      }`}
                    />
                    {catalog.productErrors.price && (
                      <p className="text-[13px] font-bold text-hibiscus mt-1">
                        {catalog.productErrors.price}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                      تصنيف الصنف داخل المتجر
                    </label>
                    <input
                      type="text"
                      value={catalog.prodCategory}
                      onChange={(e) => catalog.setProdCategory(e.target.value)}
                      placeholder="الأطباق الرئيسية"
                      className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3.5 py-2 text-[15px] text-ink focus:outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-[8px] bg-paper border border-sand">
                  <span className="text-[15px] font-bold text-ink">متاح للطلب حالياً</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={catalog.prodAvailable}
                    onClick={() => catalog.setProdAvailable((prev) => !prev)}
                    className={`min-h-[40px] px-4 py-1.5 rounded-[8px] text-[13px] font-bold transition-colors ${
                      catalog.prodAvailable
                        ? 'bg-brand text-white'
                        : 'bg-white border border-sand text-ink-muted'
                    }`}
                  >
                    {catalog.prodAvailable ? 'متوفر' : 'غير متوفر'}
                  </button>
                </div>
              </div>

              <div className="border border-sand rounded-[14px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => catalog.setShowProductAdvanced((prev) => !prev)}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-paper flex items-center justify-between text-[13px] font-bold text-ink-secondary hover:text-ink"
                >
                  <span>خيارات إضافية (الوصف، السعر قبل الخصم، الصورة)</span>
                  {catalog.showProductAdvanced ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {catalog.showProductAdvanced && (
                  <div className="p-4 space-y-3 bg-white border-t border-sand">
                    <div>
                      <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                        وصف الصنف والمكونات
                      </label>
                      <textarea
                        rows={2}
                        value={catalog.prodDesc}
                        onChange={(e) => catalog.setProdDesc(e.target.value)}
                        placeholder="يقدم مع أرز بسمتي وسلطات وخبز طازج"
                        className="w-full bg-paper border border-sand rounded-[8px] p-3 text-[15px] text-ink"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                        السعر قبل الخصم (اختياري)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={catalog.prodOrigPrice}
                        onChange={(e) => catalog.setProdOrigPrice(e.target.value)}
                        placeholder="اتركه فارغاً إن لم يكن هناك خصم"
                        className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[15px] text-ink"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-ink-secondary mb-1">
                        رابط صورة الصنف
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={catalog.prodImage}
                        onChange={(e) => catalog.setProdImage(e.target.value)}
                        className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] px-3 py-2 text-[13px] text-ink"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-sand flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => catalog.setShowProductDrawer(false)}
                  className="min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={catalog.isSubmittingProduct}
                  className="min-h-[44px] px-5 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold disabled:opacity-50"
                >
                  {catalog.isSubmittingProduct
                    ? 'جاري الحفظ...'
                    : catalog.editingProduct
                    ? 'حفظ تعديلات الصنف'
                    : 'إضافة الصنف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Delete / Hide Confirmation Modal */}
      {catalog.deleteTarget && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div
            ref={deleteModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
            className="bg-white rounded-[14px] border border-sand shadow-modal w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[8px] bg-hibiscus-soft text-hibiscus flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-confirm-title" className="text-[17px] font-bold text-ink">
                  تأكيد حذف «{catalog.deleteTarget.name}»
                </h3>
                <p className="text-[13px] text-ink-secondary mt-1">
                  {catalog.deleteTarget.type === 'store'
                    ? 'حذف المتجر سيؤدي إلى إزالته مع جميع أصنافه المرتبطة به نهائياً. يمكنك بدلاً من ذلك إيقافه مؤقتاً.'
                    : 'هل تريد حذف هذا الصنف نهائياً من القائمة، أم تفضّل إيقاف إتاحته مؤقتاً مع الاحتفاظ ببياناته؟'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {catalog.deleteTarget.canHideInstead && (
                <button
                  type="button"
                  disabled={catalog.isDeleting}
                  onClick={catalog.handleHideInsteadOfDelete}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-[8px] bg-brand text-white hover:bg-brand-deep text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <EyeOff className="w-4 h-4" />
                  {catalog.deleteTarget.type === 'store'
                    ? 'إخفاء / إيقاف المتجر مؤقتاً (موصى به)'
                    : 'إخفاء / إيقاف الصنف مؤقتاً (موصى به)'}
                </button>
              )}

              <button
                type="button"
                disabled={catalog.isDeleting}
                onClick={catalog.handleConfirmFinalDelete}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-[8px] bg-hibiscus hover:bg-hibiscus-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                {catalog.isDeleting ? 'جاري الحذف النهائي...' : 'حذف نهائي لا يمكن التراجع عنه'}
              </button>

              <button
                type="button"
                disabled={catalog.isDeleting}
                onClick={() => catalog.setDeleteTarget(null)}
                className="w-full min-h-[44px] px-4 py-2 rounded-[8px] bg-paper text-ink-secondary text-[15px] font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
