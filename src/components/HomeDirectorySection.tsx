import React from 'react';
import { Store as StoreIcon, AlertCircle, X } from 'lucide-react';
import { Store, Product } from '../types';
import { HomeCategoryTile } from '../config/homeCategories';
import { ProductSearchHit } from '../utils/productSearch';
import { StoreCard } from './StoreCard';
import { ProductCard } from './ProductCard';

interface HomeDirectorySectionProps {
  selectedTile: HomeCategoryTile | null;
  searchQuery: string;
  matchingProducts: ProductSearchHit[];
  filteredStores: Store[];
  error?: string | null;
  onRetry?: () => void;
  onSelectStore: (store: Store) => void;
  onSelectSearchProduct: (hit: { product: Product; store: Store }) => void;
  onShowAllStores: () => void;
  onCloseFilter: () => void;
}

export const HomeDirectorySection: React.FC<HomeDirectorySectionProps> = ({
  selectedTile,
  searchQuery,
  matchingProducts,
  filteredStores,
  error = null,
  onRetry,
  onSelectStore,
  onSelectSearchProduct,
  onShowAllStores,
  onCloseFilter,
}) => {
  const trimmedQuery = searchQuery.trim();
  const headingText = selectedTile
    ? `متاجر قسم «${selectedTile.name}»`
    : trimmedQuery
    ? `نتائج البحث عن «${trimmedQuery}»`
    : 'جميع المتاجر في فاقوس';

  return (
    <section
      id="filtered-stores-section"
      aria-labelledby="filtered-stores-heading"
      className="space-y-6 pt-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="filtered-stores-heading"
            className="text-[20px] lg:text-[22px] font-extrabold text-ink"
          >
            {headingText}
          </h2>
          <span className="text-[14px] font-bold text-ink-soft">
            {trimmedQuery
              ? `(${matchingProducts.length} منتج • ${filteredStores.length} متجر)`
              : `(${filteredStores.length})`}
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseFilter}
          className="min-h-[44px] px-3.5 py-1.5 rounded-[12px] bg-tile text-ink text-[13px] font-bold inline-flex items-center gap-1.5 active:scale-[.98] transition-transform duration-120 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>إغلاق التصفية</span>
        </button>
      </div>

      {trimmedQuery && matchingProducts.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[17px] font-extrabold text-ink">
              المنتجات والوجبات المطابقة ({matchingProducts.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {matchingProducts.map(({ product, store }) => (
              <div key={product.id} className="flex flex-col gap-1.5">
                {store && (
                  <button
                    type="button"
                    onClick={() => onSelectStore(store)}
                    className="self-start text-[12px] font-bold text-brand hover:underline px-1 inline-flex items-center gap-1"
                  >
                    <StoreIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>من: {store.arabicName || store.name}</span>
                  </button>
                )}
                <ProductCard
                  product={product}
                  onSelect={(p) => {
                    if (store) {
                      onSelectSearchProduct({ product: p, store });
                    }
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {error ? (
        <div className="rounded-[16px] bg-paper border border-sand p-8 text-center max-w-md mx-auto space-y-3">
          <AlertCircle className="w-10 h-10 text-badge mx-auto" />
          <p className="text-[16px] font-bold text-ink">تعذر تحميل المتاجر حالياً</p>
          <p className="text-[14px] text-ink-soft">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-5 py-2 rounded-[12px] bg-brand text-paper text-[14px] font-bold active:scale-[.98] transition-transform duration-120 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          )}
        </div>
      ) : filteredStores.length === 0 && matchingProducts.length === 0 ? (
        <div className="rounded-[16px] bg-tile/60 border border-sand p-8 text-center max-w-md mx-auto space-y-3">
          <StoreIcon className="w-10 h-10 text-ink-soft mx-auto" />
          <p className="text-[16px] font-bold text-ink">
            {trimmedQuery
              ? `لم يتم العثور على منتجات أو متاجر تطابق «${trimmedQuery}»`
              : 'لا توجد متاجر في هذا القسم الآن'}
          </p>
          <p className="text-[14px] text-ink-soft">
            يمكنك استعراض بقية المتاجر المفتوحة في فاقوس.
          </p>
          <button
            type="button"
            onClick={onShowAllStores}
            className="min-h-[44px] px-5 py-2 rounded-[12px] bg-brand text-paper text-[14px] font-bold active:scale-[.98] transition-transform duration-120 cursor-pointer"
          >
            عرض كل المتاجر
          </button>
        </div>
      ) : (
        filteredStores.length > 0 && (
          <div className="space-y-3">
            {trimmedQuery && (
              <h3 className="text-[17px] font-extrabold text-ink">
                المتاجر المطابقة ({filteredStores.length})
              </h3>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredStores.map((store) => (
                <StoreCard key={store.id} store={store} onClick={onSelectStore} />
              ))}
            </div>
          </div>
        )
      )}
    </section>
  );
};
