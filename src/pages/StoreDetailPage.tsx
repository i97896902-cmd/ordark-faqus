import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  Bike,
  Heart,
  Award,
  Search,
  CheckCircle2,
  Info,
  AlertCircle,
  Tag,
} from 'lucide-react';
import { Store, Product, Order, OrderReview } from '../types';
import { getProductsByStore, getInstantProductsByStore } from '../services/productService';
import {
  calculateStoreRatingStats,
  subscribeStoreReviews,
} from '../services/reviewService';
import { ProductCard } from '../components/ProductCard';
import { StoreTextOrderPanel } from '../components/StoreTextOrderPanel';
import { ProductModal } from '../components/ProductModal';
import { StoreReviewsSection } from '../components/StoreReviewsSection';
import { useAuth } from '../context/AuthContext';
import { useDiscounts } from '../context/DiscountContext';

interface StoreDetailPageProps {
  store: Store;
  onBack: () => void;
  onOrderSuccess: (order: Order) => void;
}

export const StoreDetailPage: React.FC<StoreDetailPageProps> = ({
  store,
  onBack,
  onOrderSuccess,
}) => {
  const { isStoreFavorited, toggleFavoriteStore } = useAuth();
  const { getStoreWideDiscount, getProductPricing } = useDiscounts();
  const storeWideDiscount = getStoreWideDiscount(store.id);
  const [products, setProducts] = useState<Product[]>(() => getInstantProductsByStore(store.id));
  const [loading, setLoading] = useState<boolean>(() => getInstantProductsByStore(store.id).length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [storeReviews, setStoreReviews] = useState<OrderReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState<boolean>(true);
  const [reviewsLoadError, setReviewsLoadError] = useState<string | null>(null);

  const isFavorited = isStoreFavorited(store.id);

  useEffect(() => {
    let isMounted = true;
    const instant = getInstantProductsByStore(store.id);
    if (instant.length > 0) {
      setProducts(instant);
      setLoading(false);
    } else {
      setLoading(true);
    }

    getProductsByStore(store.id)
      .then((data) => {
        if (isMounted) {
          setProducts(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Error loading products for store:', err);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [store.id]);

  useEffect(() => {
    setReviewsLoading(true);
    setReviewsLoadError(null);
    const unsub = subscribeStoreReviews(
      store.id,
      (list) => {
        setStoreReviews(list);
        setReviewsLoading(false);
      },
      (message) => {
        setReviewsLoadError(message);
        setReviewsLoading(false);
      }
    );
    return () => unsub();
  }, [store.id]);

  const reviewStats = useMemo(
    () => calculateStoreRatingStats(storeReviews),
    [storeReviews]
  );

  const effectiveRatingScore =
    reviewStats.reviewCount > 0 ? reviewStats.averageRating : store.ratingScore;
  const effectiveRatingCount =
    reviewStats.reviewCount > 0 ? reviewStats.reviewCount : store.ratingCount;

  const discountHighlight = useMemo(() => {
    let discountedCount = 0;
    let maxPercent = storeWideDiscount?.percentage || 0;
    for (const p of products) {
      if (p.isAvailable === false) continue;
      const pricing = getProductPricing(p);
      if (pricing.hasDiscount && pricing.discountPercent > 0) {
        discountedCount += 1;
        if (pricing.discountPercent > maxPercent) {
          maxPercent = pricing.discountPercent;
        }
      }
    }
    return { discountedCount, maxPercent };
  }, [products, getProductPricing, storeWideDiscount]);

  // Extract unique categories from store products
  const productCategories = useMemo(() => {
    const cats = new Set<string>();
    products.forEach((p) => {
      if (p.category) cats.add(p.category);
    });
    return Array.from(cats);
  }, [products]);

  // Filter products by category and search
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchDesc = p.description.toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }
      return true;
    });
  }, [products, selectedCategory, searchQuery]);

  const safeAssetUrl = (url: string | undefined, fallback: string): string => {
    if (!url) return fallback;
    const trimmed = url.trim();
    if (trimmed.startsWith('/') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return fallback;
  };

  // Dynamic Restaurant Schema.org JSON-LD for SEO with strict HTML/script character escaping (7.6.1)
  const restaurantJsonLd = useMemo(() => {
    const rawJson = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: store.name,
      description: store.description,
      image: safeAssetUrl(store.coverImage || store.logo, '/placeholders/restaurant.svg'),
      ...(store.phone ? { telephone: store.phone } : {}),
      address: {
        '@type': 'PostalAddress',
        streetAddress: store.address || 'فاقوس',
        addressLocality: 'فاقوس',
        addressRegion: 'الشرقية',
        addressCountry: 'EG',
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: store.ratingScore.toFixed(1),
        reviewCount: store.ratingCount,
      },
      openingHours: store.workingHoursText || 'Mo-Su 10:00-01:00',
    });

    return rawJson
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }, [store]);

  return (
    <div className="space-y-6 pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: restaurantJsonLd }}
      />

      {/* Back button */}
      <button
        type="button"
        onClick={onBack}
        className="min-h-11 inline-flex items-center gap-2 text-[13px] font-bold text-ink hover:text-brand bg-surface hover:bg-brand-light px-4 py-2 rounded-[8px] border border-sand transition-colors cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>العودة إلى جميع المتاجر</span>
      </button>

      {/* Store Header Card */}
      <div className="bg-surface rounded-[14px] overflow-hidden border border-sand">
        {/* Cover Photo */}
        <div className="relative h-48 sm:h-60 w-full bg-brand-deep">
          <img
            src={store.coverImage}
            alt={store.name}
            width={800}
            height={320}
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/placeholders/restaurant.svg';
            }}
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-ink/55"></div>

          {/* Favorite button */}
          <button
            type="button"
            onClick={() => toggleFavoriteStore(store.id)}
            aria-label={isFavorited ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            aria-pressed={isFavorited}
            className="absolute top-4 end-4 w-11 h-11 rounded-full bg-surface hover:bg-paper flex items-center justify-center text-ink-muted hover:text-hibiscus border border-sand transition-colors cursor-pointer"
          >
            <Heart
              className={`w-5 h-5 ${
                isFavorited ? 'fill-hibiscus text-hibiscus' : 'text-ink-muted'
              }`}
            />
          </button>

          {/* Store status pill */}
          <div className="absolute top-4 start-4 flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-[13px] font-bold ${
                store.isOpen ? 'bg-brand text-white' : 'bg-hibiscus text-white'
              }`}
            >
              {store.isOpen ? 'مفتوح للطلب الآن' : 'مغلق حالياً'}
            </span>
          </div>

          {/* Store Logo & Title in Cover bottom */}
          <div className="absolute bottom-3 sm:bottom-4 start-3 sm:start-4 end-3 sm:end-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 text-white">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[14px] p-1 bg-surface border border-sand overflow-hidden shrink-0">
                <img
                  src={store.logo}
                  alt={store.name}
                  width={80}
                  height={80}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/placeholders/restaurant.svg';
                  }}
                  className="w-full h-full object-cover rounded-[8px]"
                />
              </div>
              <div className="space-y-0.5 sm:space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="text-[20px] sm:text-[26px] font-bold truncate">
                    {store.name}
                  </h1>
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-paper shrink-0" />
                </div>
                <p className="text-[13px] sm:text-[15px] text-paper/90 line-clamp-1 max-w-lg">
                  {store.description}
                </p>
              </div>
            </div>

            {/* Numeric Rating Badge */}
            <div className="flex items-center gap-2 self-start sm:self-auto bg-ink/80 px-3 py-1.5 rounded-[8px] border border-white/20 shrink-0 tabular-nums">
              <Award className="w-4 h-4 text-warning shrink-0" />
              <div className="text-start">
                <div className="text-[13px] sm:text-[15px] font-bold text-white">
                  {effectiveRatingScore.toFixed(1)}{' '}
                  <span className="text-[13px] font-normal text-paper/80">/ 5</span>
                </div>
                <div className="text-[13px] text-paper/80">
                  ({effectiveRatingCount} تقييم معتمد)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Store Info Strip */}
        <div className="p-4 sm:p-5 bg-paper border-t border-sand grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-[13px] tabular-nums">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-ink-muted text-[13px] truncate">وقت التوصيل المتوقع</div>
              <div className="font-bold text-ink truncate">
                {store.deliveryTimeMinutes - 5} - {store.deliveryTimeMinutes + 5} دقيقة
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
              <Bike className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-ink-muted text-[13px] truncate">سعر التوصيل</div>
              <div className="font-bold text-brand truncate">
                يُحدد بواسطة الإدارة بعد تأكيد الطلب
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-warning-light text-warning flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-ink-muted text-[13px] truncate">الحد الأدنى للطلب</div>
              <div className="font-bold text-ink truncate">{store.minOrder} ج.م</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-surface border border-sand text-ink flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-ink-muted text-[13px] truncate">ساعات العمل</div>
              <div className="font-bold text-ink truncate">{store.workingHoursText || '10:00 ص - 01:00 ص'}</div>
            </div>
          </div>
        </div>
      </div>

      {(storeWideDiscount || discountHighlight.discountedCount > 0) && (
        <div
          role="status"
          className="rounded-[14px] bg-hibiscus-light border border-hibiscus/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-ink"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-hibiscus text-white flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[14px] font-bold text-ink">
                {storeWideDiscount
                  ? `خصم ${storeWideDiscount.percentage}% على جميع الأصناف المتاحة في ${store.name}`
                  : `تخفيضات نشطة حتى ${discountHighlight.maxPercent}% داخل القائمة`}
              </div>
              <div className="text-[12px] text-ink-muted">
                تُطبق الأسعار المخفضة تلقائياً في القائمة وسلة المشتريات ({discountHighlight.discountedCount} صنف مخفض)
              </div>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-hibiscus text-white text-[12px] font-bold tabular-nums">
            خصم حتى {discountHighlight.maxPercent}%
          </span>
        </div>
      )}

      {!loading && products.length === 0 ? (
        <StoreTextOrderPanel store={store} onOrderSuccess={onOrderSuccess} />
      ) : (
        <>
        {/* Product Search & Categories Navigation */}
        <div className="sticky top-14 sm:top-16 z-30 bg-paper pt-2.5 pb-2.5 space-y-3 border-b border-sand">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3">
            {/* Search within store */}
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="ابحث داخل قائمة المتجر"
                placeholder="ابحث داخل قائمة هذا المتجر..."
                className="w-full min-h-11 ps-9 pe-3 py-2 bg-surface border border-sand rounded-[8px] text-[16px] text-ink focus:outline-none focus:border-brand"
              />
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-brand text-white'
                    : 'bg-surface text-ink border border-sand hover:border-brand'
                }`}
              >
                جميع الأصناف ({products.length})
              </button>
              {productCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-11 px-4 py-2 rounded-[8px] text-[13px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-brand text-white'
                      : 'bg-surface text-ink border border-sand hover:border-brand'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" role="status" aria-label="جارٍ تحميل المنتجات">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 bg-surface rounded-[14px] border border-sand p-3.5 flex items-center gap-3.5 animate-pulse"
              >
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 bg-sand/70 rounded-[8px]" />
                  <div className="h-3 w-1/2 bg-sand/50 rounded-[8px]" />
                  <div className="h-5 w-16 bg-sand/70 rounded-[8px]" />
                </div>
                <div className="w-24 h-24 rounded-[8px] bg-sand/60 shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center bg-surface rounded-[14px] border border-sand p-8 space-y-3">
            <AlertCircle className="w-10 h-10 text-ink-muted mx-auto" />
            <h3 className="text-[17px] font-bold text-ink">لم يتم العثور على أي وجبات تطابق البحث</h3>
            <p className="text-[15px] text-ink-muted">جرب مسح البحث أو اختيار قسم آخر من القائمة أعلاه.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={setSelectedProduct}
              />
            ))}
          </div>
        )}
        </>
      )}

      {/* Customer Reviews Section */}
      <StoreReviewsSection
        storeName={store.name}
        reviews={storeReviews}
        stats={reviewStats}
        loading={reviewsLoading}
        loadError={reviewsLoadError}
      />

      {/* Product Customization Modal */}
      <ProductModal
        product={selectedProduct}
        store={store}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
};
