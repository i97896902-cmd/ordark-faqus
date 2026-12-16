import React from 'react';
import {
  Star,
  MessageSquare,
  CheckCircle2,
  Truck,
  Utensils,
  ThumbsUp,
  AlertTriangle,
} from 'lucide-react';
import { OrderReview } from '../types';
import { StoreRatingStats } from '../services/reviewService';

interface StoreReviewsSectionProps {
  storeName: string;
  reviews: OrderReview[];
  stats: StoreRatingStats;
  loading?: boolean;
  /** Set when the reviews read failed, so an empty list is not shown as "no reviews". */
  loadError?: string | null;
}

const STAR_LEVELS = [5, 4, 3, 2, 1] as const;

export const StoreReviewsSection: React.FC<StoreReviewsSectionProps> = ({
  storeName,
  reviews,
  stats,
  loading = false,
  loadError = null,
}) => {
  const visibleReviews = reviews.filter((r) => !r.isHidden);
  const showLoadError = Boolean(loadError) && visibleReviews.length === 0;

  return (
    <section
      aria-labelledby="store-reviews-heading"
      className="bg-surface rounded-[14px] border border-sand p-4 sm:p-6 space-y-5"
    >
      {showLoadError && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[10px] border border-warning bg-warning-light px-3 py-2 text-[13px] font-bold text-ink"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-warning mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-sand">
        <div>
          <h2
            id="store-reviews-heading"
            className="text-[18px] sm:text-[20px] font-extrabold text-ink flex items-center gap-2"
          >
            <Star className="w-5 h-5 fill-warning text-warning shrink-0" />
            <span>تقييمات عملاء {storeName}</span>
          </h2>
          <p className="text-[13px] text-ink-muted mt-0.5">
            تقييمات حقيقية موثقة من عملاء استلموا طلباتهم فعلياً عبر اوردارك
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-paper border border-sand px-3 py-1.5 rounded-[10px] self-start sm:self-auto tabular-nums">
          <span className="text-[20px] font-extrabold text-ink font-mono">
            {stats.reviewCount > 0 ? stats.averageRating.toFixed(1) : '—'}
          </span>
          <span className="text-[13px] text-ink-muted">/ 5</span>
          <span className="text-[13px] font-bold text-brand">
            ({stats.reviewCount} تقييم)
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3" role="status" aria-label="جاري تحميل التقييمات">
          <div className="h-20 rounded-[12px] bg-paper animate-pulse" />
          <div className="h-24 rounded-[12px] bg-paper animate-pulse" />
        </div>
      ) : visibleReviews.length === 0 ? (
        <div className="py-10 text-center bg-paper rounded-[12px] border border-sand p-6 space-y-2">
          <MessageSquare className="w-9 h-9 text-ink-muted mx-auto" />
          <h3 className="text-[15px] font-bold text-ink">لا توجد تقييمات منشورة بعد</h3>
          <p className="text-[13px] text-ink-muted max-w-md mx-auto">
            بعد استلام طلبك من هذا المتجر ستتمكن من تقييم جودة المنتجات والتوصيل والخدمة هنا.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Summary Box: Distribution + Category Averages */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-paper rounded-[12px] border border-sand p-4">
            <div className="md:col-span-5 flex flex-col justify-center items-center text-center border-b md:border-b-0 md:border-e border-sand pb-3 md:pb-0 md:pe-4 space-y-1.5">
              <div className="text-[34px] font-extrabold text-ink font-mono leading-none tabular-nums">
                {stats.averageRating.toFixed(1)}
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-4 h-4 ${
                      s <= Math.round(stats.averageRating)
                        ? 'fill-warning text-warning'
                        : 'text-sand'
                    }`}
                  />
                ))}
              </div>
              <div className="text-[13px] font-bold text-ink-muted">
                بناءً على {stats.reviewCount} تقييم موثق
              </div>

              {(stats.productAverage > 0 ||
                stats.deliveryAverage > 0 ||
                stats.serviceAverage > 0) && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[12px] font-bold text-ink-secondary">
                  {stats.productAverage > 0 && (
                    <span className="inline-flex items-center gap-1 bg-white border border-sand px-2 py-1 rounded-[8px]">
                      <Utensils className="w-3.5 h-3.5 text-brand" />
                      المنتجات: {stats.productAverage.toFixed(1)}
                    </span>
                  )}
                  {stats.deliveryAverage > 0 && (
                    <span className="inline-flex items-center gap-1 bg-white border border-sand px-2 py-1 rounded-[8px]">
                      <Truck className="w-3.5 h-3.5 text-brand" />
                      التوصيل: {stats.deliveryAverage.toFixed(1)}
                    </span>
                  )}
                  {stats.serviceAverage > 0 && (
                    <span className="inline-flex items-center gap-1 bg-white border border-sand px-2 py-1 rounded-[8px]">
                      <ThumbsUp className="w-3.5 h-3.5 text-brand" />
                      الخدمة: {stats.serviceAverage.toFixed(1)}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="md:col-span-7 flex flex-col justify-center space-y-1.5">
              {STAR_LEVELS.map((level) => {
                const count = stats.distribution[level] || 0;
                const percent =
                  stats.reviewCount > 0 ? Math.round((count / stats.reviewCount) * 100) : 0;
                return (
                  <div key={level} className="flex items-center gap-2 text-[13px]">
                    <span className="w-10 font-bold text-ink flex items-center gap-1 shrink-0 font-mono">
                      {level}
                      <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-white border border-sand overflow-hidden">
                      <div
                        className="h-full bg-warning rounded-full transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="w-9 text-end text-ink-muted font-mono tabular-nums">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Individual Verified Review Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleReviews.map((review) => (
              <article
                key={review.id}
                className="bg-white rounded-[12px] border border-sand p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[14px] font-extrabold text-ink truncate">
                        {review.customerDisplayName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand bg-brand-light px-2 py-0.5 rounded-[8px]">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>طلب مستلم</span>
                      </span>
                    </div>
                    <div className="text-[12px] text-ink-muted mt-0.5 font-mono">
                      {new Date(review.createdAt).toLocaleDateString('ar-EG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0 bg-warning-light px-2 py-1 rounded-[8px]">
                    <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                    <span className="text-[13px] font-extrabold text-ink font-mono">
                      {review.rating.toFixed(1)}
                    </span>
                  </div>
                </div>

                {review.comment && (
                  <p className="text-[14px] text-ink-secondary leading-relaxed">
                    {review.comment}
                  </p>
                )}

                {(review.productRating || review.deliveryRating || review.serviceRating) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[12px] text-ink-muted">
                    {review.productRating && (
                      <span>المنتجات: {review.productRating}/5</span>
                    )}
                    {review.deliveryRating && (
                      <span>• التوصيل: {review.deliveryRating}/5</span>
                    )}
                    {review.serviceRating && (
                      <span>• الخدمة: {review.serviceRating}/5</span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
