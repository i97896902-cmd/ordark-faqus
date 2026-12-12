import React, { useState } from 'react';
import { Star, X, CheckCircle2, MessageSquare } from 'lucide-react';
import { Order, OrderReview } from '../types';
import { createOrderReview } from '../services/reviewService';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

interface OrderReviewModalProps {
  order: Order | null;
  onClose: () => void;
  onSubmitted: (review: OrderReview) => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

const RATING_LABELS: Record<number, string> = {
  1: 'سيء جداً',
  2: 'مقبول',
  3: 'جيد',
  4: 'جيد جداً',
  5: 'ممتاز',
};

interface StarRowProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  required?: boolean;
  size?: 'lg' | 'sm';
}

const StarRatingInput: React.FC<StarRowProps> = ({
  label,
  value,
  onChange,
  required = false,
  size = 'sm',
}) => {
  const iconSize = size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';
  const btnSize = size === 'lg' ? 'min-w-[44px] min-h-[44px]' : 'min-w-[38px] min-h-[38px]';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[14px] font-bold text-ink">
          {label}
          {required && <span className="text-hibiscus ms-1">*</span>}
        </span>
        {value > 0 && (
          <span className="text-[12px] font-bold text-brand bg-brand-light px-2 py-0.5 rounded-[8px]">
            {RATING_LABELS[value]}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {STAR_VALUES.map((star) => {
          const active = star <= value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} من 5 نجوم`}
              onClick={() => onChange(star)}
              className={`${btnSize} rounded-[8px] flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                active ? 'text-warning' : 'text-sand hover:text-warning/60'
              }`}
            >
              <Star className={`${iconSize} ${active ? 'fill-warning text-warning' : ''}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const OrderReviewModal: React.FC<OrderReviewModalProps> = ({
  order,
  onClose,
  onSubmitted,
}) => {
  const [overallRating, setOverallRating] = useState(5);
  const [productRating, setProductRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dialogRef = useDialogAccessibility(Boolean(order), onClose);

  if (!order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const saved = await createOrderReview(order, {
        rating: overallRating,
        productRating,
        deliveryRating,
        serviceRating,
        comment: comment.trim() || undefined,
      });
      onSubmitted(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال التقييم حالياً.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-review-modal-title"
        tabIndex={-1}
        className="bg-white rounded-[16px] border border-sand shadow-modal w-full max-w-lg p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-sand">
          <div>
            <h2 id="order-review-modal-title" className="text-[18px] font-extrabold text-ink">
              تقييم تجربتك مع {order.storeName}
            </h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              طلب رقم{' '}
              <span className="font-mono font-bold text-brand" dir="ltr">
                #{order.orderNumber}
              </span>
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="إغلاق نافذة التقييم"
            className="min-w-[40px] min-h-[40px] rounded-[8px] bg-paper flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-4 rounded-[12px] bg-paper border border-sand space-y-3">
            <StarRatingInput
              label="التقييم العام للتجربة"
              value={overallRating}
              onChange={setOverallRating}
              required
              size="lg"
            />
          </div>

          <div className="p-4 rounded-[12px] bg-white border border-sand space-y-3">
            <div className="text-[13px] font-bold text-ink-muted">
              تقييم تفصيلي (اختياري):
            </div>
            <StarRatingInput
              label="جودة المنتجات والطعام"
              value={productRating}
              onChange={setProductRating}
            />
            <StarRatingInput
              label="سرعة وجودة التوصيل"
              value={deliveryRating}
              onChange={setDeliveryRating}
            />
            <StarRatingInput
              label="التعامل ومستوى الخدمة"
              value={serviceRating}
              onChange={setServiceRating}
            />
          </div>

          <div>
            <label
              htmlFor="review-comment-input"
              className="flex items-center gap-1.5 text-[14px] font-bold text-ink mb-1.5"
            >
              <MessageSquare className="w-4 h-4 text-brand" />
              <span>أضف تعليقك (اختياري)</span>
            </label>
            <textarea
              id="review-comment-input"
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="شاركنا رأيك في جودة الطلب، التغليف، وسرعة التوصيل..."
              className="w-full p-3 bg-paper focus:bg-white border border-sand rounded-[10px] text-[15px] text-ink focus:outline-none focus:border-brand"
            />
            <div className="text-[12px] text-ink-muted text-end mt-1 font-mono tabular-nums">
              {comment.length} / 500
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-hibiscus-light border border-hibiscus/30 text-[13px] font-bold text-hibiscus"
            >
              {errorMsg}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-paper text-ink-secondary text-[14px] font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-[10px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'جاري إرسال التقييم...' : 'إرسال التقييم'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
