import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  Store as StoreIcon,
  Tag,
  Percent,
  Package,
  Calendar,
  ChevronLeft,
  RotateCcw,
} from 'lucide-react';
import { Offer, Product, Store } from '../types';
import { useDiscounts } from '../context/DiscountContext';
import { INITIAL_PRODUCTS } from '../data/initialData';
import { getAllProducts } from '../services/productService';

interface OffersPageProps {
  offers: Offer[];
  stores: Store[];
  onSelectStore: (store: Store) => void;
  onNavigateToCategory: (category: string) => void;
}

function formatExpiryDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('ar-EG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OffersPage: React.FC<OffersPageProps> = ({
  offers,
  stores,
  onSelectStore,
  onNavigateToCategory: _onNavigateToCategory,
}) => {
  const { activeDiscounts, getProductPricing, getStoreDiscountSummary, discountsLoadState } =
    useDiscounts();
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [allProducts, setAllProducts] = useState<Product[]>(INITIAL_PRODUCTS);

  useEffect(() => {
    let mounted = true;
    getAllProducts()
      .then((list) => {
        if (mounted && Array.isArray(list) && list.length > 0) {
          setAllProducts(list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const activeOffers = useMemo(
    () => offers.filter((o) => o.isActive && o.discountType !== 'free_delivery'),
    [offers]
  );

  const storesById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const productsById = useMemo(
    () => new Map(allProducts.map((p) => [p.id, p])),
    [allProducts]
  );

  const hasAnyActivePromotions = activeOffers.length > 0 || activeDiscounts.length > 0;

  const filteredStores =
    selectedCategoryFilter === 'all'
      ? stores
      : stores.filter((s) => s.category === selectedCategoryFilter);

  return (
    <div className="space-y-8 pb-20">
      {/* Automatic Active Store & Product Discounts + Legacy Offers */}
      {!hasAnyActivePromotions ? (
        discountsLoadState.error ? (
          <section
            aria-labelledby="offers-unavailable-heading"
            className="bg-white rounded-[18px] border border-[#F3D1D5] p-7 sm:p-10 text-center space-y-3"
          >
            <div className="w-14 h-14 rounded-full bg-[#FDF0F1] border border-[#F3D1D5] text-[#C82333] flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h1
              id="offers-unavailable-heading"
              className="text-[22px] sm:text-[26px] font-extrabold text-ink"
            >
              تعذر تحميل العروض الآن
            </h1>
            <p className="text-[14px] sm:text-[15px] text-ink-muted max-w-lg mx-auto leading-relaxed">
              {discountsLoadState.error}
            </p>
            <p className="text-[13px] sm:text-[14px] text-ink-muted max-w-lg mx-auto leading-relaxed">
              هذه مشكلة في قراءة العروض من الخادم، وليست حذفاً لها. يمكنك الطلب كالمعتاد من
              المتاجر المتاحة أدناه.
            </p>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          </section>
        ) : (
          <section
            aria-labelledby="no-offers-heading"
            className="bg-white rounded-[18px] border border-sand p-7 sm:p-10 text-center space-y-3"
          >
            <div className="w-14 h-14 rounded-full bg-paper border border-sand text-ink-muted flex items-center justify-center mx-auto">
              <Tag className="w-7 h-7" />
            </div>
            <h1 id="no-offers-heading" className="text-[22px] sm:text-[26px] font-extrabold text-ink">
              لا يوجد عروض الآن
            </h1>
            <p className="text-[14px] sm:text-[15px] text-ink-muted max-w-lg mx-auto leading-relaxed">
              لا توجد عروض أو خصومات أو توصيل مجاني متاحة في الوقت الحالي. يمكنك الطلب مباشرة من جميع مطاعم ومتاجر فاقوس المتاحة أدناه، وتحدّد الإدارة سعر التوصيل بعد تأكيد الطلب.
            </p>
          </section>
        )
      ) : (
        <div className="space-y-6">
          {activeDiscounts.length > 0 && (
            <section aria-labelledby="active-discounts-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1
                    id="active-discounts-heading"
                    className="text-[22px] sm:text-[26px] font-extrabold text-ink flex items-center gap-2"
                  >
                    <Percent className="w-6 h-6 text-hibiscus shrink-0" />
                    <span>العروض والخصومات المتاحة الآن ({activeDiscounts.length})</span>
                  </h1>
                  <p className="text-[13px] sm:text-[14px] text-ink-muted mt-0.5">
                    تُطبّق هذه الخصومات تلقائياً داخل المنيو وسلة المشتريات دون الحاجة لإدخال كوبون.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDiscounts.map((discount) => {
                  const matchedStore = storesById.get(discount.storeId);
                  const matchedProduct =
                    discount.scope === 'product' && discount.productId
                      ? productsById.get(discount.productId)
                      : undefined;
                  const resolvedProductPricing = matchedProduct
                    ? getProductPricing(matchedProduct)
                    : null;
                  const expiryLabel = formatExpiryDate(discount.endsAt);

                  return (
                    <article
                      key={discount.id}
                      className="bg-white rounded-[16px] border border-sand hover:border-brand transition-colors p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={matchedStore?.logo || '/placeholders/restaurant.svg'}
                              alt={matchedStore?.arabicName || matchedStore?.name || discount.storeName}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  '/placeholders/restaurant.svg';
                              }}
                              className="w-12 h-12 rounded-[10px] object-cover border border-sand shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-[13px] font-bold text-brand truncate">
                                {matchedStore?.arabicName || matchedStore?.name || discount.storeName}
                              </div>
                              <h2 className="text-[17px] font-extrabold text-ink leading-snug line-clamp-1">
                                {discount.title}
                              </h2>
                            </div>
                          </div>

                          <span className="px-3 py-1 rounded-full bg-hibiscus text-white text-[13px] font-extrabold tabular-nums shrink-0">
                            خصم {discount.percentage}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-paper border border-sand font-bold text-ink">
                            {discount.scope === 'store' ? (
                              <>
                                <StoreIcon className="w-3.5 h-3.5 text-brand" />
                                <span>خصم شامل على جميع أصناف المطعم</span>
                              </>
                            ) : (
                              <>
                                <Package className="w-3.5 h-3.5 text-brand" />
                                <span>
                                  عرض خاص على: {discount.productName || matchedProduct?.name || 'صنف محدد'}
                                </span>
                              </>
                            )}
                          </span>

                          {expiryLabel && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-warning-light text-warning font-bold tabular-nums">
                              <Calendar className="w-3.5 h-3.5" />
                              <span>ساري حتى {expiryLabel}</span>
                            </span>
                          )}
                        </div>

                        {matchedProduct && resolvedProductPricing?.hasDiscount ? (
                          <div className="rounded-[12px] bg-paper border border-sand px-3.5 py-2.5 flex items-center justify-between gap-2 tabular-nums">
                            <span className="text-[13px] font-bold text-ink truncate">
                              {matchedProduct.name}
                            </span>
                            <div className="flex items-baseline gap-2 shrink-0">
                              <span className="text-[13px] text-ink-muted line-through">
                                {resolvedProductPricing.originalPrice} ج.م
                              </span>
                              <span className="text-[16px] font-extrabold text-hibiscus">
                                {resolvedProductPricing.finalPrice} ج.م
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[13px] text-ink-muted leading-relaxed">
                            اطلب الآن واستمتع بخصم فوري {discount.percentage}% يُحسب تلقائياً عند إضافة الأصناف للسلة.
                          </p>
                        )}
                      </div>

                      {matchedStore && (
                        <button
                          type="button"
                          onClick={() => onSelectStore(matchedStore)}
                          className="w-full min-h-[44px] px-4 py-2 rounded-[10px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>اطلب بالخصم من {matchedStore.arabicName || matchedStore.name}</span>
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {activeOffers.length > 0 && (
            <section aria-label="أكواد العروض المتاحة" className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="bg-white rounded-[16px] border border-sand p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-brand-light text-brand text-[12px] font-bold">
                      {offer.badgeText || `خصم ${offer.discountPercent}%`}
                    </span>
                    <span dir="ltr" className="font-mono text-[13px] font-bold text-ink">
                      {offer.code}
                    </span>
                  </div>
                  <h2 className="text-[17px] font-bold text-ink">{offer.title}</h2>
                  <p className="text-[13px] text-ink-muted">{offer.description}</p>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* Delivery Pricing Info Banner */}
      <div className="bg-gradient-to-r from-brand-deep via-brand to-brand-deep rounded-[14px] p-6 sm:p-8 text-white relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              اطلب من أفضل مطاعم ومتاجر فاقوس!
            </h2>
            <p className="text-xs sm:text-sm text-paper max-w-xl leading-relaxed">
              تصفّح المنيو الكامل بأسعار المتاجر المباشرة، وأكّد طلبك بسهولة، وستحدد الإدارة سعر التوصيل المناسب لموقعك وتُظهره لك في شاشة التتبع فور تأكيد الطلب.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-[14px] p-5 text-center shrink-0 space-y-2 min-w-[220px]">
            <div className="w-12 h-12 rounded-full bg-white/20 text-white flex items-center justify-center mx-auto">
              <Bike className="w-6 h-6" />
            </div>
            <div className="text-base font-bold text-white">
              توصيل حسب موقعك بدقة
            </div>
            <div className="text-xs text-paper flex items-center justify-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber" />
              <span>يُحدد سعر التوصيل بعد تأكيد الطلب</span>
            </div>
          </div>
        </div>
      </div>

      {/* Category filter tabs for Stores */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink flex items-center gap-2">
              <StoreIcon className="w-5 h-5 text-brand" />
              <span>اطلب الآن من متاجر فاقوس</span>
            </h2>
            <p className="text-xs text-ink-muted">
              جميع المطاعم والمحلات المتاحة للطلب الفوري في فاقوس
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'restaurant', label: 'المطاعم' },
              { id: 'bakery', label: 'الحلويات والمخابز' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedCategoryFilter(tab.id)}
                className={`px-4 py-2 rounded-[10px] text-xs font-bold transition-all border shrink-0 cursor-pointer ${
                  selectedCategoryFilter === tab.id
                    ? 'bg-brand text-white border-brand'
                    : 'bg-white text-ink border-sand hover:border-brand'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {filteredStores.map((store) => {
            const discountSummary = getStoreDiscountSummary(store.id);
            return (
              <div
                key={store.id}
                onClick={() => onSelectStore(store)}
                className="bg-white rounded-[14px] p-4 border border-sand hover:border-brand transition-all cursor-pointer flex items-center gap-3.5 group"
              >
                <img
                  src={store.logo}
                  alt={store.name}
                  className="w-14 h-14 rounded-[8px] object-cover border border-sand transition-transform"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-bold text-ink truncate group-hover:text-brand">
                      {store.name}
                    </div>
                    {discountSummary.badgeLabel && (
                      <span className="px-2 py-0.5 rounded-full bg-hibiscus text-white text-[11px] font-bold tabular-nums shrink-0">
                        {discountSummary.badgeLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] text-ink-muted mt-0.5">
                    {store.categoryNameAr}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[12px] font-bold text-brand bg-brand-light px-2 py-0.5 rounded-md">
                      التوصيل يُحدد بعد التأكيد
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
