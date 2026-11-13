import React from 'react';
import {
  Store,
  Package,
  Plus,
  Search,
  X,
  Edit3,
  Trash2,
  Check,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { Product } from '../../../types';
import { useAdminCatalog } from '../hooks/useAdminCatalog';

interface ProductsDetailPanelProps {
  filteredProducts: Product[];
  catalog: ReturnType<typeof useAdminCatalog>;
}

export const ProductsDetailPanel: React.FC<ProductsDetailPanelProps> = ({
  filteredProducts,
  catalog,
}) => {
  return (
    <section
      aria-label="أصناف المتجر المحدد"
      className={`lg:col-span-7 bg-white rounded-[14px] border border-sand p-4 space-y-4 ${
        catalog.mobileShowProducts ? 'block' : 'hidden lg:block'
      }`}
    >
      {catalog.selectedStore ? (
        <>
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => catalog.setMobileShowProducts(false)}
              className="min-h-[44px] px-3 py-2 rounded-[8px] bg-paper border border-sand text-ink text-[13px] font-bold flex items-center gap-1.5"
            >
              <ArrowRight className="w-4 h-4" />
              العودة إلى قائمة المتاجر
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-sand">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={catalog.selectedStore.logo}
                alt={catalog.selectedStore.name}
                className="w-12 h-12 rounded-[8px] object-cover border border-sand bg-paper shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-[17px] font-bold text-ink truncate">
                  أصناف «{catalog.selectedStore.name}» ({catalog.storeProducts.length})
                </h2>
                <p className="text-[13px] text-ink-muted">
                  عدّل السعر مباشرة واضغط Enter أو خارج الحقل للحفظ الفوري
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={catalog.handleOpenAddProduct}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[13px] font-bold flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              إضافة صنف جديد
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={catalog.productSearch}
              onChange={(e) => catalog.setProductSearch(e.target.value)}
              placeholder="ابحث عن صنف داخل المتجر..."
              className="w-full min-h-[44px] bg-paper border border-sand rounded-[8px] pr-10 pl-9 py-2 text-[15px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
            />
            {catalog.productSearch && (
              <button
                type="button"
                onClick={() => catalog.setProductSearch('')}
                aria-label="مسح بحث الأصناف"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-ink-muted hover:text-ink absolute left-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {catalog.isLoadingProducts ? (
            <div className="py-12 text-center text-[15px] text-ink-muted flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-brand" />
              جاري تحميل أصناف المتجر...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Package className="w-9 h-9 text-ink-muted mx-auto stroke-[1.75]" />
              <p className="text-[15px] font-bold text-ink">
                لا توجد أصناف مسجلة في هذا المتجر
              </p>
              <p className="text-[13px] text-ink-muted">
                أضف أول صنف الآن ليظهر للعملاء في صفحة المتجر.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[64vh] overflow-y-auto pr-0.5">
              {filteredProducts.map((prod) => {
                const currentPriceStr =
                  catalog.inlinePrices[prod.id] !== undefined
                    ? catalog.inlinePrices[prod.id]
                    : String(prod.price);
                const isSaving = Boolean(catalog.savingProductIds[prod.id]);
                const isSaved = Boolean(catalog.savedProductIds[prod.id]);

                return (
                  <div
                    key={prod.id}
                    className={`rounded-[14px] border p-3 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      prod.isAvailable
                        ? 'bg-paper/60 border-sand'
                        : 'bg-sand/30 border-sand opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={prod.image}
                        alt={prod.name}
                        loading="lazy"
                        className="w-12 h-12 rounded-[8px] object-cover border border-sand bg-white shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[15px] font-bold text-ink truncate">
                            {prod.name}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-sand text-[13px] text-ink-muted">
                            {prod.category || 'عام'}
                          </span>
                          {isSaving && (
                            <span className="text-[13px] font-bold text-brand flex items-center gap-1">
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              جاري الحفظ...
                            </span>
                          )}
                          {!isSaving && isSaved && (
                            <span className="px-2 py-0.5 rounded-full bg-success-soft text-success text-[13px] font-bold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              تم الحفظ
                            </span>
                          )}
                        </div>
                        {prod.description && (
                          <p className="text-[13px] text-ink-muted truncate mt-0.5">
                            {prod.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center bg-white border border-sand rounded-[8px] px-2.5 min-h-[44px] focus-within:border-brand">
                        <label htmlFor={`price-${prod.id}`} className="sr-only">
                          سعر {prod.name}
                        </label>
                        <input
                          id={`price-${prod.id}`}
                          type="number"
                          min="1"
                          step="0.5"
                          value={currentPriceStr}
                          onChange={(e) =>
                            catalog.setInlinePrices((prev) => ({
                              ...prev,
                              [prod.id]: e.target.value,
                            }))
                          }
                          onBlur={(e) =>
                            catalog.handleInlinePriceCommit(prod, e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-20 text-[15px] font-bold text-ink bg-transparent focus:outline-none text-center"
                        />
                        <span className="text-[13px] font-bold text-ink-muted mr-1">
                          ج.م
                        </span>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={prod.isAvailable}
                        onClick={() => catalog.handleInlineAvailabilityToggle(prod)}
                        className={`min-h-[44px] px-3 py-2 rounded-[8px] border text-[13px] font-bold transition-colors ${
                          prod.isAvailable
                            ? 'bg-success-soft text-success border-success/25 hover:bg-success-soft/80'
                            : 'bg-white text-ink-muted border-sand hover:text-ink'
                        }`}
                      >
                        {prod.isAvailable ? 'متوفر' : 'غير متوفر'}
                      </button>

                      <button
                        type="button"
                        onClick={() => catalog.handleOpenEditProduct(prod)}
                        aria-label={`تعديل تفاصيل ${prod.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-[8px] bg-white border border-sand text-ink-secondary hover:text-ink flex items-center justify-center"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          catalog.setDeleteTarget({
                            type: 'product',
                            id: prod.id,
                            name: prod.name,
                            canHideInstead: prod.isAvailable,
                          })
                        }
                        aria-label={`حذف الصنف ${prod.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-[8px] bg-white border border-sand text-hibiscus hover:bg-hibiscus-soft/40 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="py-16 text-center space-y-2">
          <Store className="w-10 h-10 text-ink-muted mx-auto stroke-[1.75]" />
          <p className="text-[17px] font-bold text-ink">اختر متجراً من القائمة</p>
          <p className="text-[13px] text-ink-muted">
            اختر أي متجر من اليمين لعرض وتعديل أصنافه وأسعاره مباشرة.
          </p>
        </div>
      )}
    </section>
  );
};
