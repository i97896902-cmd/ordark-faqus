import React, { useEffect, useMemo, useState } from 'react';
import {
  Star,
  Eye,
  EyeOff,
  Search,
  MessageSquare,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { OrderReview, Store } from '../../types';
import {
  calculateStoreRatingStats,
  subscribeAllReviewsAdmin,
  toggleReviewVisibility,
} from '../../services/reviewService';
import { recordAdminActivity } from './adminConstants';

interface ReviewsTabProps {
  stores: Store[];
  actorName: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onActivityLogged: () => void;
  onRefreshStores: () => void;
}

export const ReviewsTab: React.FC<ReviewsTabProps> = ({
  stores,
  actorName,
  onNotify,
  onActivityLogged,
  onRefreshStores,
}) => {
  const [reviews, setReviews] = useState<OrderReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllReviewsAdmin((list) => {
      setReviews(list);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const overallStats = useMemo(() => calculateStoreRatingStats(reviews), [reviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((rev) => {
      if (visibilityFilter === 'visible' && rev.isHidden) return false;
      if (visibilityFilter === 'hidden' && !rev.isHidden) return false;
      if (storeFilter !== 'all' && rev.storeId !== storeFilter) return false;
      if (q) {
        const matchCustomer = rev.customerDisplayName.toLowerCase().includes(q);
        const matchOrder = rev.orderNumber.toLowerCase().includes(q);
        const matchStore = rev.storeName.toLowerCase().includes(q);
        const matchComment = (rev.comment || '').toLowerCase().includes(q);
        if (!matchCustomer && !matchOrder && !matchStore && !matchComment) return false;
      }
      return true;
    });
  }, [reviews, visibilityFilter, storeFilter, searchQuery]);

  const handleToggleVisibility = async (review: OrderReview) => {
    if (busyId) return;
    const nextHidden = !review.isHidden;
    setBusyId(review.id);
    try {
      const updated = await toggleReviewVisibility(
        review,
        nextHidden,
        actorName,
        nextHidden ? 'مخالف لسياسة التقييمات' : undefined
      );
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      recordAdminActivity(
        nextHidden ? 'إخفاء تقييم عميل مخالف' : 'إعادة إظهار تقييم عميل',
        `#${review.orderNumber} (${review.storeName})`,
        actorName
      );
      onActivityLogged();
      onRefreshStores();
      onNotify(
        nextHidden ? 'تم إخفاء التقييم المخالف وتحديث متوسط المتجر' : 'تم إعادة نشر التقييم',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر تحديث حالة التقييم.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Header */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between">
          <div>
            <div className="text-[13px] font-bold text-[#6C7C74]">متوسط التقييم العام</div>
            <div className="text-[24px] font-extrabold text-[#17231E] font-mono tabular-nums mt-0.5">
              {overallStats.reviewCount > 0 ? overallStats.averageRating.toFixed(1) : '—'} / 5
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#FEF6E6] text-[#D97706] flex items-center justify-center">
            <Star className="w-5 h-5 fill-[#D97706]" />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between">
          <div>
            <div className="text-[13px] font-bold text-[#6C7C74]">التقييمات المنشورة</div>
            <div className="text-[24px] font-extrabold text-[#0B6B4C] font-mono tabular-nums mt-0.5">
              {reviews.filter((r) => !r.isHidden).length}
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#E8F5EF] text-[#0B6B4C] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex items-center justify-between">
          <div>
            <div className="text-[13px] font-bold text-[#6C7C74]">التقييمات المخفية</div>
            <div className="text-[24px] font-extrabold text-[#C82333] font-mono tabular-nums mt-0.5">
              {reviews.filter((r) => r.isHidden).length}
            </div>
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#FDF0F1] text-[#C82333] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `الكل (${reviews.length})` },
              {
                id: 'visible',
                label: `المنشورة (${reviews.filter((r) => !r.isHidden).length})`,
              },
              {
                id: 'hidden',
                label: `المخفية (${reviews.filter((r) => r.isHidden).length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setVisibilityFilter(f.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-[10px] text-[13px] font-bold cursor-pointer transition-colors ${
                visibilityFilter === f.id
                  ? 'bg-[#0B6B4C] text-white'
                  : 'bg-[#F3F5F4] text-[#4A5A52] hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            aria-label="تصفية حسب المتجر"
            className="min-h-[40px] px-3 rounded-[10px] bg-[#F3F5F4] border border-[#E6EBE8] text-[13px] font-bold text-ink"
          >
            <option value="all">جميع المتاجر</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-[#6C7C74] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالعميل أو رقم الطلب..."
              className="min-h-[40px] ps-9 pe-3 rounded-[10px] bg-[#F3F5F4] border border-[#E6EBE8] text-[13px] text-ink focus:outline-none focus:border-[#0B6B4C]"
            />
          </div>
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-10 text-center text-[14px] text-[#6C7C74]">
          جاري تحميل تقييمات العملاء...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#E6EBE8] p-12 text-center space-y-2">
          <MessageSquare className="w-10 h-10 text-[#6C7C74] mx-auto" />
          <h3 className="text-[16px] font-bold text-[#17231E]">لا توجد تقييمات مطابقة</h3>
          <p className="text-[13px] text-[#6C7C74]">
            ستظهر تقييمات العملاء هنا بمجرد قيامهم بتقييم طلباتهم المستلمة.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReviews.map((review) => (
            <article
              key={review.id}
              className={`bg-white rounded-[16px] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                review.isHidden ? 'border-[#F3D1D5] bg-[#FFF9FA]' : 'border-[#E6EBE8]'
              }`}
            >
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[15px] font-extrabold text-[#17231E]">
                    {review.customerDisplayName}
                  </span>
                  <span className="text-[12px] font-mono font-bold text-[#0B6B4C] bg-[#E8F5EF] px-2 py-0.5 rounded-[8px]" dir="ltr">
                    #{review.orderNumber}
                  </span>
                  <span className="text-[13px] font-bold text-[#5C6D65]">
                    • {review.storeName}
                  </span>
                  <span className="inline-flex items-center gap-1 bg-[#FEF6E6] text-[#B45309] px-2 py-0.5 rounded-[8px] text-[12px] font-bold">
                    <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                    <span>{review.rating} / 5</span>
                  </span>
                  {review.isHidden && (
                    <span className="inline-flex items-center gap-1 bg-[#FDF0F1] text-[#C82333] px-2 py-0.5 rounded-[8px] text-[12px] font-bold">
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>مخفي عن المتجر</span>
                    </span>
                  )}
                </div>

                {review.comment && (
                  <p className="text-[14px] text-[#394A42] leading-relaxed">
                    «{review.comment}»
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#6C7C74]">
                  {review.productRating && <span>المنتجات: {review.productRating}/5</span>}
                  {review.deliveryRating && <span>التوصيل: {review.deliveryRating}/5</span>}
                  {review.serviceRating && <span>الخدمة: {review.serviceRating}/5</span>}
                  <span className="font-mono">
                    {new Date(review.createdAt).toLocaleString('ar-EG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === review.id}
                onClick={() => handleToggleVisibility(review)}
                className={`min-h-[40px] px-4 py-2 rounded-[10px] text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${
                  review.isHidden
                    ? 'bg-[#E8F5EF] text-[#0B6B4C] border border-[#0B6B4C]/30 hover:bg-[#D8EDE3]'
                    : 'bg-[#FDF0F1] text-[#C82333] border border-[#F3D1D5] hover:bg-[#FCE2E5]'
                }`}
              >
                {review.isHidden ? (
                  <>
                    <Eye className="w-4 h-4" />
                    <span>إعادة النشر</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-4 h-4" />
                    <span>إخفاء التقييم المخالف</span>
                  </>
                )}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReviewsTab;
