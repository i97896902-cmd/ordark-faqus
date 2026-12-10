import React, { useState, useMemo } from 'react';
import {
  LayoutGrid,
  Search,
  Store as StoreIcon,
  ArrowRight,
  SlidersHorizontal,
  X,
  Utensils,
  Coffee,
  Cake,
  ShoppingBasket,
  Pizza,
  Drumstick,
  CupSoda,
  Salad,
} from 'lucide-react';
import { Store, Product } from '../types';
import {
  HOME_CATEGORY_TILES,
  HomeCategoryTile,
  doesStoreMatchTile,
} from '../config/homeCategories';
import { StoreCard } from '../components/StoreCard';
import { ProductCard } from '../components/ProductCard';
import { ProductModal } from '../components/ProductModal';
import { INITIAL_PRODUCTS } from '../data/initialData';
import { normalizeArabicSearch, searchCatalogProducts } from '../utils/productSearch';

interface CategoriesPageProps {
  stores: Store[];
  loading?: boolean;
  initialCategoryId?: string | null;
  onSelectStore: (store: Store) => void;
  onBackToHome: () => void;
}

const CategoryIconRender: React.FC<{ tile: HomeCategoryTile }> = ({ tile }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    const FallbackIcon =
      tile.fallbackLucide === 'coffee'
        ? Coffee
        : tile.fallbackLucide === 'cake'
        ? Cake
        : tile.fallbackLucide === 'shopping-basket'
        ? ShoppingBasket
        : tile.fallbackLucide === 'pizza'
        ? Pizza
        : tile.fallbackLucide === 'drumstick'
        ? Drumstick
        : tile.fallbackLucide === 'cup-soda'
        ? CupSoda
        : tile.fallbackLucide === 'salad'
        ? Salad
        : Utensils;

    return (
      <div className="w-16 h-16 rounded-full bg-mint-soft border border-mint text-brand flex items-center justify-center shrink-0">
        <FallbackIcon className="w-7 h-7" />
      </div>
    );
  }

  return (
    <img
      src={tile.iconPath}
      alt={tile.name}
      width={68}
      height={68}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-16 h-16 sm:w-[68px] sm:h-[68px] object-contain shrink-0"
    />
  );
};

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  stores,
  loading = false,
  initialCategoryId = null,
  onSelectStore,
  onBackToHome,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(
    initialCategoryId
  );
  const [localSearch, setLocalSearch] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'deliveryFee' | 'fastest'>('rating');
  const [selectedSearchProduct, setSelectedSearchProduct] = useState<{
    product: Product;
    store: Store;
  } | null>(null);

  const activeStores = useMemo(
    () => stores.filter((s) => s.status !== 'suspended'),
    [stores]
  );

  // Count how many stores belong to each category tile
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    HOME_CATEGORY_TILES.forEach((tile) => {
      counts[tile.id] = activeStores.filter((store) =>
        doesStoreMatchTile(store, tile)
      ).length;
    });
    return counts;
  }, [activeStores]);

  const selectedTile = useMemo(
    () => HOME_CATEGORY_TILES.find((t) => t.id === selectedTileId) || null,
    [selectedTileId]
  );

  const matchingProducts = useMemo(() => {
    if (!localSearch.trim()) return [];
    const hits = searchCatalogProducts(INITIAL_PRODUCTS, activeStores, localSearch, 30);
    return hits.filter((hit) => {
      if (!hit.store) return false;
      if (openOnly && !(hit.store.isOpen && hit.store.status === 'active')) return false;
      if (selectedTile && !doesStoreMatchTile(hit.store, selectedTile)) return false;
      return true;
    });
  }, [activeStores, localSearch, openOnly, selectedTile]);

  const productMatchedStoreIds = useMemo(
    () => new Set(matchingProducts.map((h) => h.product.storeId)),
    [matchingProducts]
  );

  const filteredStores = useMemo(() => {
    const q = normalizeArabicSearch(localSearch);

    return activeStores
      .filter((store) => {
        if (openOnly && !(store.isOpen && store.status === 'active')) {
          return false;
        }
        if (selectedTile && !doesStoreMatchTile(store, selectedTile)) {
          return false;
        }
        if (q) {
          const blob = normalizeArabicSearch(
            `${store.name} ${store.arabicName || ''} ${store.categoryNameAr || ''} ${
              store.description || ''
            } ${(store.tags || []).join(' ')}`
          );
          if (!blob.includes(q) && !productMatchedStoreIds.has(store.id)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aOpen = a.isOpen && a.status === 'active';
        const bOpen = b.isOpen && b.status === 'active';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;

        if (sortBy === 'deliveryFee') {
          return (a.deliveryFee ?? 15) - (b.deliveryFee ?? 15);
        }
        if (sortBy === 'fastest') {
          const aMin = a.deliveryTimeMinutes ?? 30;
          const bMin = b.deliveryTimeMinutes ?? 30;
          return aMin - bMin;
        }
        if (b.ratingScore !== a.ratingScore) return b.ratingScore - a.ratingScore;
        return (b.ratingCount || 0) - (a.ratingCount || 0);
      });
  }, [activeStores, openOnly, selectedTile, localSearch, sortBy, productMatchedStoreIds]);

  return (
    <div className="space-y-7 pb-6">
      {/* Page Header Banner */}
      <section className="rounded-[20px] bg-gradient-to-l from-brand-deep via-brand-deep to-brand-night px-5 sm:px-8 py-6 text-paper flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-amber text-[13px] font-bold">
            <LayoutGrid className="w-4 h-4" />
            <span>دليل أقسام ومتاجر فاقوس</span>
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-extrabold text-paper leading-tight">
            تصفح جميع الأقسام
          </h1>
          <p className="text-[14px] sm:text-[15px] text-paper/90 max-w-[54ch]">
            اختر القسم المفضل لديك لاستعراض المطاعم، الكافيهات، الحلويات، والسوبر ماركت المتاحة للتوصيل السريع.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToHome}
          className="self-start md:self-center min-h-[44px] px-4 py-2 rounded-full bg-paper/15 hover:bg-paper/25 text-paper border border-paper/20 text-[13px] font-bold inline-flex items-center gap-2 active:scale-[.98] transition-all cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </section>

      {/* Category Cards Grid */}
      <section aria-label="قائمة الأقسام">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {HOME_CATEGORY_TILES.map((tile) => {
            const isSelected = selectedTileId === tile.id;
            const count = categoryCounts[tile.id] ?? 0;

            return (
              <button
                key={tile.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedTileId((prev) => (prev === tile.id ? null : tile.id))
                }
                className={`min-h-[132px] rounded-[16px] p-3.5 flex flex-col items-center justify-center gap-2 hover-tile-lift active:scale-[.98] transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? 'bg-mint-soft ring-2 ring-brand'
                    : 'bg-tile'
                }`}
              >
                <CategoryIconRender tile={tile} />
                <div className="text-center space-y-0.5">
                  <div className="text-[15px] font-extrabold text-ink leading-tight">
                    {tile.name}
                  </div>
                  <div className="text-[13px] font-bold text-ink-soft">
                    {count} {count === 1 ? 'متجر' : 'متاجر'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section
        aria-label="أدوات البحث والفرز"
        className="rounded-[16px] bg-tile/70 border border-sand p-3.5 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
      >
        {/* Search inside selected category */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-soft absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={
              selectedTile
                ? `ابحث داخل قسم ${selectedTile.name}...`
                : 'ابحث باسم المطعم أو الأكلة أو القسم...'
            }
            aria-label="ابحث داخل الأقسام"
            className="w-full ps-10 pe-9 min-h-[44px] bg-paper rounded-full text-[16px] font-medium text-ink placeholder:text-ink-soft border border-sand focus:border-brand focus:outline-none"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch('')}
              aria-label="مسح البحث"
              className="absolute end-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-ink-soft hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Pills: All Categories reset + Open Now + Sort */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedTileId(null)}
            className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold transition-colors cursor-pointer ${
              selectedTileId === null
                ? 'bg-brand text-paper'
                : 'bg-paper text-ink border border-sand hover:bg-mint-soft'
            }`}
          >
            كل الأقسام ({activeStores.length})
          </button>

          <button
            type="button"
            aria-pressed={openOnly}
            onClick={() => setOpenOnly((prev) => !prev)}
            className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold transition-colors cursor-pointer ${
              openOnly
                ? 'bg-brand text-paper'
                : 'bg-paper text-ink border border-sand hover:bg-mint-soft'
            }`}
          >
            مفتوح الآن فقط
          </button>

          <div className="inline-flex items-center gap-1.5 bg-paper border border-sand rounded-full px-3 min-h-[44px]">
            <SlidersHorizontal className="w-4 h-4 text-brand shrink-0" />
            <label htmlFor="categories-sort" className="text-[13px] font-bold text-ink-soft">
              ترتيب:
            </label>
            <select
              id="categories-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'rating' | 'deliveryFee' | 'fastest')
              }
              className="bg-transparent text-[13px] font-extrabold text-ink focus:outline-none cursor-pointer pe-1"
            >
              <option value="rating">الأعلى تقييماً</option>
              <option value="fastest">الأسرع توصيلاً</option>
              <option value="deliveryFee">الأقل رسوم توصيل</option>
            </select>
          </div>
        </div>
      </section>

      {/* Stores Listing Section */}
      <section aria-labelledby="categories-stores-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2
              id="categories-stores-heading"
              className="text-[20px] lg:text-[22px] font-extrabold text-ink relative inline-block pb-1.5"
            >
              <span>
                {selectedTile ? `متاجر قسم «${selectedTile.name}»` : 'جميع المتاجر المتاحة'}
              </span>
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 w-10 h-[3px] rounded-full bg-brand"
              />
            </h2>
            <span className="text-[14px] font-bold text-ink-soft">
              ({filteredStores.length} متجر)
            </span>
          </div>

          {(selectedTileId || localSearch || openOnly) && (
            <button
              type="button"
              onClick={() => {
                setSelectedTileId(null);
                setLocalSearch('');
                setOpenOnly(false);
              }}
              className="min-h-[44px] px-3.5 rounded-[12px] bg-tile text-ink text-[13px] font-bold inline-flex items-center gap-1.5 hover:bg-mint-soft transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>إعادة ضبط الفلاتر</span>
            </button>
          )}
        </div>

        {localSearch.trim() && matchingProducts.length > 0 && (
          <div className="space-y-3 pt-1">
            <h3 className="text-[17px] font-extrabold text-ink">
              المنتجات المطابقة ({matchingProducts.length})
            </h3>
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
                        setSelectedSearchProduct({ product: p, store });
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-[16px] border border-sand bg-paper overflow-hidden animate-pulse"
              >
                <div className="aspect-[3/2] bg-tile" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 bg-tile rounded-[8px] w-2/3" />
                  <div className="h-3.5 bg-tile rounded-[8px] w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredStores.length === 0 && matchingProducts.length === 0 ? (
          <div className="rounded-[16px] bg-tile/60 border border-sand p-8 text-center max-w-md mx-auto space-y-3">
            <StoreIcon className="w-10 h-10 text-ink-soft mx-auto" />
            <p className="text-[16px] font-bold text-ink">
              لا توجد منتجات أو متاجر مطابقة للبحث أو القسم المحدد
            </p>
            <p className="text-[14px] text-ink-soft">
              جرّب اختيار قسم آخر أو عرض جميع المتاجر المتاحة في فاقوس.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedTileId(null);
                setLocalSearch('');
                setOpenOnly(false);
              }}
              className="min-h-[44px] px-5 py-2 rounded-[12px] bg-brand text-paper text-[14px] font-bold active:scale-[.98] transition-transform cursor-pointer"
            >
              عرض كل المتاجر
            </button>
          </div>
        ) : (
          filteredStores.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredStores.map((store) => (
                <StoreCard
                  key={store.id}
                  store={store}
                  onClick={onSelectStore}
                />
              ))}
            </div>
          )
        )}
      </section>

      <ProductModal
        product={selectedSearchProduct?.product || null}
        store={selectedSearchProduct?.store || null}
        onClose={() => setSelectedSearchProduct(null)}
      />
    </div>
  );
};
