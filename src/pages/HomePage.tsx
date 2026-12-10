import React, { useState, useMemo, useEffect } from 'react';
import {
  Star,
  ArrowLeft,
  ChevronLeft,
  Gift,
  Headphones,
  ShieldCheck,
  Utensils,
  Coffee,
  Cake,
  ShoppingBasket,
  Pizza,
  Drumstick,
  CupSoda,
  Salad,
  Store as StoreIcon,
  AlertCircle,
  X,
} from 'lucide-react';
import { Store, Offer, Product } from '../types';
import { HeroBanners } from '../components/HeroBanners';
import { StoreCard } from '../components/StoreCard';
import { ProductCard } from '../components/ProductCard';
import { ProductModal } from '../components/ProductModal';
import { INITIAL_PRODUCTS } from '../data/initialData';
import { getAllProducts } from '../services/productService';
import { normalizeArabicSearch, searchCatalogProducts } from '../utils/productSearch';
import { buildRouteUrl, isPlainLeftClick } from '../utils/navigation';
import {
  HOME_CATEGORY_TILES,
  HomeCategoryTile,
  doesStoreMatchTile,
  FAST_DELIVERY_CARD_CONFIG,
  HOME_FEATURES_ITEMS,
} from '../config/homeCategories';

interface HomePageProps {
  stores: Store[];
  offers: Offer[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectStore: (store: Store) => void;
  onNavigate: (page: string) => void;
}

const CategoryTileIcon: React.FC<{ tile: HomeCategoryTile }> = ({ tile }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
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
      <div className="w-14 h-14 lg:w-16 lg:h-16 rounded-full bg-mint-soft border border-mint text-brand flex items-center justify-center shrink-0">
        <FallbackIcon className="w-7 h-7" />
      </div>
    );
  }

  return (
    <img
      src={tile.iconPath}
      alt={tile.name}
      width={64}
      height={64}
      loading="lazy"
      decoding="async"
      onError={() => setImgFailed(true)}
      className="w-16 h-16 object-contain shrink-0"
    />
  );
};

export const HomePage: React.FC<HomePageProps> = ({
  stores,
  offers,
  loading,
  error = null,
  onRetry,
  searchQuery,
  onSearchChange,
  onSelectStore,
  onNavigate,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [showAllStoresDirectory, setShowAllStoresDirectory] = useState<boolean>(false);
  const [allCatalogProducts, setAllCatalogProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [selectedSearchProduct, setSelectedSearchProduct] = useState<{
    product: Product;
    store: Store;
  } | null>(null);
  const hasHydratedProductsRef = React.useRef(false);

  useEffect(() => {
    if (!searchQuery.trim() || hasHydratedProductsRef.current) return;
    hasHydratedProductsRef.current = true;
    getAllProducts()
      .then((list) => {
        if (list && list.length > 0) setAllCatalogProducts(list);
      })
      .catch(() => {});
  }, [searchQuery]);

  const activeStores = useMemo(
    () => stores.filter((s) => s.status !== 'suspended'),
    [stores]
  );

  // Top-Rated Stores (Max 4 on Desktop): Open first, minimum ratingCount >= 10 (with fallback to all active stores if fewer than 4 meet >=10), sorted by ratingScore descending
  const topRatedStores = useMemo(() => {
    const eligible = activeStores.filter((s) => (s.ratingCount ?? 0) >= 10);
    const pool = eligible.length > 0 ? eligible : activeStores;

    return [...pool]
      .sort((a, b) => {
        const aOpen = a.isOpen && a.status === 'active';
        const bOpen = b.isOpen && b.status === 'active';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        if (b.ratingScore !== a.ratingScore) return b.ratingScore - a.ratingScore;
        return (b.ratingCount || 0) - (a.ratingCount || 0);
      })
      .slice(0, 4);
  }, [activeStores]);

  const selectedTile = useMemo(
    () => HOME_CATEGORY_TILES.find((t) => t.id === selectedTileId) || null,
    [selectedTileId]
  );

  const matchingProducts = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const baseHits = searchCatalogProducts(allCatalogProducts, activeStores, searchQuery, 36);
    if (!selectedTile) return baseHits;
    return baseHits.filter((hit) => hit.store && doesStoreMatchTile(hit.store, selectedTile));
  }, [allCatalogProducts, activeStores, searchQuery, selectedTile]);

  const productMatchedStoreIds = useMemo(
    () => new Set(matchingProducts.map((h) => h.product.storeId)),
    [matchingProducts]
  );

  // Filtered stores when a category tile, search query, or "عرض الكل" is active
  const filteredStores = useMemo(() => {
    const q = normalizeArabicSearch(searchQuery);
    return activeStores
      .filter((store) => {
        if (selectedTile && !doesStoreMatchTile(store, selectedTile)) {
          return false;
        }
        if (q) {
          const matchName =
            normalizeArabicSearch(store.name).includes(q) ||
            (store.arabicName && normalizeArabicSearch(store.arabicName).includes(q));
          const matchDesc = normalizeArabicSearch(store.description || '').includes(q);
          const matchTags = (store.tags || []).some((t) =>
            normalizeArabicSearch(t).includes(q)
          );
          const matchCat = normalizeArabicSearch(store.categoryNameAr || '').includes(q);
          const hasMatchingProducts = productMatchedStoreIds.has(store.id);
          return matchName || matchDesc || matchTags || matchCat || hasMatchingProducts;
        }
        return true;
      })
      .sort((a, b) => {
        const aOpen = a.isOpen && a.status === 'active';
        const bOpen = b.isOpen && b.status === 'active';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        return b.ratingScore - a.ratingScore;
      });
  }, [activeStores, selectedTile, searchQuery, productMatchedStoreIds]);

  const isFilterOrDirectoryActive =
    Boolean(selectedTile) || Boolean(searchQuery.trim()) || showAllStoresDirectory;

  const handleSelectTile = (tileId: string) => {
    setSelectedTileId((prev) => (prev === tileId ? null : tileId));
    setShowAllStoresDirectory(true);
    setTimeout(() => {
      document
        .getElementById('filtered-stores-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const handleShowAllStores = () => {
    setSelectedTileId(null);
    onSearchChange('');
    setShowAllStoresDirectory(true);
    setTimeout(() => {
      document
        .getElementById('filtered-stores-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  return (
    <div className="w-full space-y-8 pb-16">
      {/* 1. Hero Banners Section */}
      <HeroBanners
        offers={offers}
        loading={loading}
        onExploreOffers={() => onNavigate('offers')}
      />

      {/* 2. Browse Categories Section ("تصفح الأقسام") */}
      <section
        id="home-categories-section"
        aria-labelledby="browse-categories-heading"
        className="space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="browse-categories-heading"
            className="text-[20px] lg:text-[22px] font-extrabold text-ink relative inline-block pb-1.5"
          >
            <span>تصفح الأقسام</span>
            <span
              aria-hidden="true"
              className="absolute bottom-0 right-0 w-10 h-[3px] rounded-full bg-ink"
            />
          </h2>

          <a
            href="#filtered-stores-section"
            onClick={(e) => {
              e.preventDefault();
              handleShowAllStores();
            }}
            aria-label="عرض كل الأقسام والمتاجر"
            className="min-h-[44px] px-2 text-[14px] font-bold text-brand inline-flex items-center gap-1.5 active:scale-[.98] transition-transform duration-120"
          >
            <span>عرض الكل</span>
            <ArrowLeft className="w-4 h-4" />
          </a>
        </div>

        {loading ? (
          <div
            role="status"
            aria-label="جاري تحميل الأقسام"
            className="grid grid-cols-5 gap-3.5"
          >
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[112px] rounded-[16px] bg-tile animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-3 pb-1 md:grid md:grid-cols-5 md:gap-3.5 md:overflow-visible">
            {HOME_CATEGORY_TILES.map((tile) => {
              const isSelected = selectedTileId === tile.id;
              return (
                <button
                  key={tile.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectTile(tile.id)}
                  className={`snap-start shrink-0 w-[21%] min-w-[78px] md:w-auto min-h-[110px] lg:min-h-[116px] rounded-[16px] p-3 flex flex-col items-center justify-center gap-2 hover-tile-lift active:scale-[.98] transition-all duration-120 cursor-pointer ${
                    isSelected
                      ? 'bg-mint-soft ring-2 ring-brand'
                      : 'bg-tile'
                  }`}
                >
                  <CategoryTileIcon tile={tile} />
                  <span className="text-[14px] font-bold text-ink text-center leading-tight truncate max-w-full">
                    {tile.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Filtered / Directory Stores & Product Search Results */}
      {isFilterOrDirectoryActive && (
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
                {selectedTile
                  ? `متاجر قسم «${selectedTile.name}»`
                  : searchQuery.trim()
                  ? `نتائج البحث عن «${searchQuery.trim()}»`
                  : 'جميع المتاجر في فاقوس'}
              </h2>
              <span className="text-[14px] font-bold text-ink-soft">
                {searchQuery.trim()
                  ? `(${matchingProducts.length} منتج • ${filteredStores.length} متجر)`
                  : `(${filteredStores.length})`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedTileId(null);
                onSearchChange('');
                setShowAllStoresDirectory(false);
              }}
              className="min-h-[44px] px-3.5 py-1.5 rounded-[12px] bg-tile text-ink text-[13px] font-bold inline-flex items-center gap-1.5 active:scale-[.98] transition-transform duration-120 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>إغلاق التصفية</span>
            </button>
          </div>

          {/* Matching Products Grid (when searching) */}
          {searchQuery.trim() && matchingProducts.length > 0 && (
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
                          setSelectedSearchProduct({ product: p, store });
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
              <p className="text-[16px] font-bold text-ink">
                تعذر تحميل المتاجر حالياً
              </p>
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
                {searchQuery.trim()
                  ? `لم يتم العثور على منتجات أو متاجر تطابق «${searchQuery.trim()}»`
                  : 'لا توجد متاجر في هذا القسم الآن'}
              </p>
              <p className="text-[14px] text-ink-soft">
                يمكنك استعراض بقية المتاجر المفتوحة في فاقوس.
              </p>
              <button
                type="button"
                onClick={handleShowAllStores}
                className="min-h-[44px] px-5 py-2 rounded-[12px] bg-brand text-paper text-[14px] font-bold active:scale-[.98] transition-transform duration-120 cursor-pointer"
              >
                عرض كل المتاجر
              </button>
            </div>
          ) : (
            filteredStores.length > 0 && (
              <div className="space-y-3">
                {searchQuery.trim() && (
                  <h3 className="text-[17px] font-extrabold text-ink">
                    المتاجر المطابقة ({filteredStores.length})
                  </h3>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {filteredStores.map((store) => (
                    <StoreCard
                      key={store.id}
                      store={store}
                      onClick={onSelectStore}
                    />
                  ))}
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* 3. Top-Rated Row (~75% Right) + Fast Delivery Promo Card (~25% Left) */}
      <section aria-labelledby="top-rated-heading">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Right Column (75% on Desktop): Top-Rated Stores Header + 4 Store Cards */}
          <div className="lg:col-span-9 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Star className="w-6 h-6 text-star fill-star shrink-0" />
                <h2
                  id="top-rated-heading"
                  className="text-[20px] lg:text-[22px] font-extrabold text-ink relative inline-block pb-1.5"
                >
                  <span>أعلى تقييماً</span>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 right-0 w-10 h-[3px] rounded-full bg-ink"
                  />
                </h2>
              </div>

              <a
                href="#filtered-stores-section"
                onClick={(e) => {
                  e.preventDefault();
                  handleShowAllStores();
                }}
                aria-label="عرض كل المتاجر الأعلى تقييماً"
                className="min-h-[44px] px-2 text-[14px] font-bold text-brand inline-flex items-center gap-1.5 active:scale-[.98] transition-transform duration-120"
              >
                <span>عرض الكل</span>
                <ArrowLeft className="w-4 h-4" />
              </a>
            </div>

            {loading ? (
              <div
                role="status"
                aria-label="جاري تحميل المتاجر الأعلى تقييماً"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5"
              >
                {Array.from({ length: 4 }).map((_, idx) => (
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
            ) : error ? (
              <div className="rounded-[16px] bg-paper border border-sand p-6 text-center space-y-3">
                <p className="text-[15px] font-bold text-ink">
                  تعذر تحميل المتاجر حالياً
                </p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="min-h-[44px] px-5 py-2 rounded-[12px] bg-brand text-paper text-[14px] font-bold cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                )}
              </div>
            ) : (
              <div className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-3.5 pb-1 md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-3.5 md:overflow-visible">
                {topRatedStores.map((store) => (
                  <div
                    key={store.id}
                    className="snap-start shrink-0 w-[72%] sm:w-[56%] md:w-auto"
                  >
                    <StoreCard store={store} onClick={onSelectStore} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Left Column (25% on Desktop, Full Width on Tablet & Mobile): Fast Delivery Card */}
          <aside
            aria-label="مميزات التوصيل السريع"
            className="lg:col-span-3 rounded-[20px] bg-mint p-5 flex flex-row lg:flex-col xl:flex-row items-center justify-between gap-3 overflow-hidden relative"
          >
            {/* Right side of Promo Card: Heading, Subtitle, Button */}
            <div className="flex-1 text-start space-y-2 z-10">
              <h3 className="text-[20px] xl:text-[22px] font-extrabold text-ink leading-snug whitespace-pre-line">
                {FAST_DELIVERY_CARD_CONFIG.title}
              </h3>
              <p className="text-[13px] font-bold text-ink-soft">
                {FAST_DELIVERY_CARD_CONFIG.subtitle}
              </p>
              <div className="pt-1.5">
                <a
                  href={buildRouteUrl({ page: FAST_DELIVERY_CARD_CONFIG.targetPage })}
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return;
                    e.preventDefault();
                    onNavigate(FAST_DELIVERY_CARD_CONFIG.targetPage);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-brand-ink text-paper text-[13px] font-bold inline-flex items-center gap-1 active:scale-[.98] transition-transform duration-120"
                >
                  <span>{FAST_DELIVERY_CARD_CONFIG.ctaLabel}</span>
                  <ChevronLeft className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Left side of Promo Card: Green Scooter Courier Illustration */}
            <div className="w-[125px] sm:w-[145px] lg:w-[138px] xl:w-[142px] shrink-0 flex items-end justify-center">
              <img
                src={FAST_DELIVERY_CARD_CONFIG.illustrationPath}
                alt="مندوب توصيل على سكوتر أخضر"
                width={150}
                height={128}
                loading="lazy"
                decoding="async"
                className="w-full h-auto object-contain"
              />
            </div>
          </aside>
        </div>
      </section>

      {/* 4. Features Strip ("شريط المميزات") */}
      <section
        aria-label="مميزات منصة أوردرك فاقوس"
        className="relative rounded-[20px] bg-mint-soft px-4 py-5 lg:px-8 lg:py-6 overflow-hidden"
      >
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0">
          {HOME_FEATURES_ITEMS.map((item, idx) => {
            const IconComponent =
              item.icon === 'star'
                ? Star
                : item.icon === 'gift'
                ? Gift
                : item.icon === 'headphones'
                ? Headphones
                : ShieldCheck;

            return (
              <div
                key={item.id}
                className={`flex items-center justify-start lg:justify-center gap-3 px-2 ${
                  idx > 0 ? 'lg:border-r lg:border-sand' : ''
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-paper border-2 border-brand text-brand flex items-center justify-center shrink-0">
                  <IconComponent className="w-5 h-5" />
                </div>
                <span className="text-[14px] font-bold text-ink leading-snug">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bottom-Left Decorative Green Leaf */}
        <svg
          viewBox="0 0 80 70"
          fill="none"
          aria-hidden="true"
          className="absolute -bottom-2 -left-1 w-16 h-14 pointer-events-none"
        >
          <path
            d="M4 10 C22 6, 44 22, 48 56 C24 54, 8 36, 4 10 Z"
            fill="var(--color-brand)"
          />
          <path
            d="M4 10 C20 26, 34 40, 48 56"
            stroke="var(--color-brand-deep)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M48 56 C52 38, 64 28, 78 28 C74 46, 62 56, 48 56 Z"
            fill="var(--color-brand-ink)"
          />
        </svg>
      </section>

      {/* Quick Product Modal from Global Search */}
      <ProductModal
        product={selectedSearchProduct?.product || null}
        store={selectedSearchProduct?.store || null}
        onClose={() => setSelectedSearchProduct(null)}
      />
    </div>
  );
};
