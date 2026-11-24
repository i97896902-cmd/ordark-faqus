import React from 'react';
import { Heart, Star, Bike } from 'lucide-react';
import { Store } from '../types';
import { useAuth } from '../context/AuthContext';
import { buildRouteUrl, isPlainLeftClick } from '../utils/navigation';
import { FAQOUS_DELIVERY_PROMO, isFaqousDeliveryPromoActive } from '../../shared';

interface StoreCardProps {
  store: Store;
  onClick: (store: Store) => void;
}

const CATEGORY_PLACEHOLDER_MAP: Record<string, string> = {
  restaurant: '/placeholders/restaurant.svg',
  cafe: '/placeholders/cafe.svg',
  bakery: '/placeholders/bakery.svg',
  sweets: '/placeholders/sweets.svg',
  supermarket: '/placeholders/supermarket.svg',
  pharmacy: '/placeholders/pharmacy.svg',
  grocery: '/placeholders/grocery.svg',
};

export function formatRatingCount(count: number): string {
  if (count >= 1000) {
    const kVal = (count / 1000).toFixed(1).replace(/\.0$/, '');
    return `${kVal}k`;
  }
  return String(count);
}

export function formatDeliveryTimeRange(minutes: number): string {
  const base = Math.max(15, minutes || 30);
  const low = Math.max(15, base - 5);
  const high = base + 10;
  return `${low}–${high} د`;
}

export const StoreCard: React.FC<StoreCardProps> = ({ store, onClick }) => {
  const { toggleFavoriteStore, isStoreFavorited } = useAuth();
  const favorited = isStoreFavorited(store.id);
  const isStoreOpen = store.isOpen && store.status === 'active';

  const fallbackImage =
    CATEGORY_PLACEHOLDER_MAP[store.category] || '/placeholders/restaurant.svg';
  const hasRealLogo =
    Boolean(store.logo) && !store.logo.startsWith('/placeholders/');
  const hasRealCover =
    Boolean(store.coverImage) && !store.coverImage.startsWith('/placeholders/');
  const imageSrc = hasRealLogo
    ? store.logo
    : hasRealCover
    ? store.coverImage
    : store.logo || store.coverImage || fallbackImage;

  const displayName = store.arabicName || store.name;

  return (
    <article className="relative group bg-paper rounded-[16px] border border-sand overflow-hidden hover-card-lift transition-all duration-150">
      {/* Entire Card is a Real <a> Link */}
      <a
        href={buildRouteUrl({ page: 'store_detail', storeId: store.id })}
        onClick={(e) => {
          if (!isPlainLeftClick(e)) return;
          e.preventDefault();
          onClick(store);
        }}
        aria-label={`فتح متجر ${displayName} — ${
          store.ratingCount > 0
            ? `تقييم ${store.ratingScore.toFixed(1)}`
            : 'متجر جديد'
        } — ${isStoreOpen ? 'مفتوح الآن' : 'مغلق حالياً'}`}
        className="block focus-visible:outline-none active:scale-[.98] transition-transform duration-120"
      >
        {/* 3:2 Store Photo with Top 16px Corners */}
        <div className="relative w-full aspect-[3/2] bg-tile overflow-hidden">
          <img
            src={imageSrc}
            alt={displayName}
            width={360}
            height={240}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== window.location.origin + fallbackImage) {
                target.src = fallbackImage;
              }
            }}
            className={`w-full h-full object-cover transition-transform duration-300 ${
              !isStoreOpen ? 'grayscale opacity-75' : ''
            }`}
          />

          {/* Closed Store Badge */}
          {!isStoreOpen && (
            <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-ink/85 text-paper text-[13px] font-bold">
              مغلق حاليًا
            </span>
          )}

          {/* White Rating Pill at Bottom-Right of Image */}
          <div
            dir="ltr"
            className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-paper/95 text-ink text-[13px] font-bold flex items-center gap-1 shadow-xs"
          >
            {store.ratingCount > 0 ? (
              <>
                <Star className="w-3.5 h-3.5 text-star fill-star shrink-0" />
                <span>{store.ratingScore.toFixed(1)}</span>
                <span className="text-ink-soft font-medium">
                  ({formatRatingCount(store.ratingCount)})
                </span>
              </>
            ) : (
              <span>جديد</span>
            )}
          </div>
        </div>

        {/* Store Name & Delivery Metadata Below Image */}
        <div className="p-3.5 text-start">
          <h3 className="text-[16px] font-bold text-ink truncate leading-snug">
            {displayName}
          </h3>

          <div className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <Bike className="w-4 h-4 text-ink-soft shrink-0" />
              <span>{formatDeliveryTimeRange(store.deliveryTimeMinutes)}</span>
            </span>
            <span aria-hidden="true" className="text-sand">
              |
            </span>
            <span>
              {isFaqousDeliveryPromoActive() ? (
                <span className="inline-flex items-center gap-1">
                  {store.deliveryFee > FAQOUS_DELIVERY_PROMO.feeEgp && (
                    <span className="line-through text-ink-muted text-[12px]">
                      {store.deliveryFee} ج.م
                    </span>
                  )}
                  <span className="text-brand font-bold">
                    {FAQOUS_DELIVERY_PROMO.feeEgp} ج.م
                  </span>
                </span>
              ) : store.deliveryFee === 0 ? (
                'توصيل مجاني'
              ) : (
                `${store.deliveryFee} ج.م`
              )}
            </span>
          </div>
        </div>
      </a>

      {/* Independent Favorite Heart Button at Top-Left of Image */}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleFavoriteStore(store.id);
        }}
        aria-label={
          favorited
            ? `إزالة ${displayName} من المفضلة`
            : `إضافة ${displayName} إلى المفضلة`
        }
        aria-pressed={favorited}
        className="absolute top-1.5 left-1.5 z-10 min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-[.98] transition-transform duration-120 cursor-pointer"
      >
        <span
          className={`w-8 h-8 rounded-full flex items-center justify-center shadow-xs transition-colors ${
            favorited
              ? 'bg-badge text-paper'
              : 'bg-paper/95 text-ink hover:bg-paper'
          }`}
        >
          <Heart className={`w-4 h-4 ${favorited ? 'fill-current' : ''}`} />
        </span>
      </button>
    </article>
  );
};
