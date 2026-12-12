import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  RotateCcw,
  XCircle,
  Volume2,
  VolumeX,
  ShieldCheck,
  CheckCircle2,
  Clock,
  UserPlus,
  Mail,
  Lock,
  Star,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Order, OrderReview, OrderStatus } from '../types';
import {
  updateOrderStatus,
  subscribeSingleOrder,
  linkGuestOrdersToAccount,
} from '../services/orderService';
import { getReviewByOrderId } from '../services/reviewService';
import { OrderStatusTimeline } from '../components/OrderStatusTimeline';
import { KitchenOrderTicket } from '../components/KitchenOrderTicket';
import { OrderReviewModal } from '../components/OrderReviewModal';
import { COMPLAINTS_CONTACT } from '../../shared';
import { useAuth } from '../context/AuthContext';
import { useInputFocusScroll } from '../hooks/useVisualViewport';

interface OrderTrackingPageProps {
  initialOrder: Order;
  onBackToHome: () => void;
  onReorder: (order: Order) => void;
  onSwitchToAdminForOrder?: (order: Order) => void;
}

const PROGRESS_STEPS: { id: OrderStatus; label: string }[] = [
  { id: 'new', label: 'استلام الطلب' },
  { id: 'accepted', label: 'تأكيد المتجر' },
  { id: 'preparing', label: 'قيد التحضير' },
  { id: 'out_for_delivery', label: 'في الطريق' },
  { id: 'delivered', label: 'تم التوصيل' },
];

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  initialOrder,
  onBackToHome,
  onReorder,
  onSwitchToAdminForOrder,
}) => {
  const { isAdmin, currentUser, loginWithEmail, loginWithGoogle, updateProfileDetails } =
    useAuth();
  const handleInputFocus = useInputFocusScroll();
  const [order, setOrder] = useState<Order>(initialOrder);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>(
    'تم تأكيد الطلب'
  );
  const [cancelling, setCancelling] = useState(false);

  // Optional Post-Order Account Creation (only shown AFTER order is completed for guests)
  const [postOrderEmail, setPostOrderEmail] = useState('');
  const [postOrderPassword, setPostOrderPassword] = useState('');
  const [postOrderAuthBusy, setPostOrderAuthBusy] = useState(false);
  const [postOrderAuthError, setPostOrderAuthError] = useState<string | null>(null);
  const [postOrderAccountLinked, setPostOrderAccountLinked] = useState(false);
  const [dismissPostOrderSignup, setDismissPostOrderSignup] = useState(false);
  const [existingReview, setExistingReview] = useState<OrderReview | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    let active = true;
    if (order.status === 'delivered') {
      getReviewByOrderId(order.id)
        .then((rev) => {
          if (active) setExistingReview(rev);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [order.id, order.status]);

  useEffect(() => {
    const unsub = subscribeSingleOrder(initialOrder.id, initialOrder, (updated) => {
      setOrder((prev) => {
        if (prev.status !== updated.status) {
          setStatusAnnouncement(`تحديث حالة الطلب: ${updated.statusNotes || updated.status}`);
          if (
            updated.status === 'delivered' &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            try {
              confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
            } catch {
              // ignore
            }
          }
        }
        return updated;
      });
    });
    return () => unsub();
  }, [initialOrder]);

  const currentStepIndex = (() => {
    if (order.status === 'under_review') return 0;
    const idx = PROGRESS_STEPS.findIndex((s) => s.id === order.status);
    return idx >= 0 ? idx : 0;
  })();

  const canCustomerCancel =
    order.status === 'new' || order.status === 'under_review';

  const handleCancelOrder = async () => {
    if (!canCustomerCancel || cancelling) return;
    setCancelling(true);
    try {
      const updated = await updateOrderStatus(
        order.id,
        'cancelled',
        'تم إلغاء الطلب بناءً على رغبة العميل قبل البدء في التحضير'
      );
      if (updated) {
        setOrder(updated);
        setStatusAnnouncement('تم إلغاء الطلب');
      }
    } finally {
      setCancelling(false);
    }
  };

  const handlePostOrderEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (postOrderAuthBusy) return;
    setPostOrderAuthError(null);

    if (!postOrderEmail.trim() || !postOrderEmail.includes('@')) {
      setPostOrderAuthError('يرجى إدخال بريد إلكتروني صحيح');
      return;
    }
    if (postOrderPassword.length < 6) {
      setPostOrderAuthError('كلمة المرور يجب أن لا تقل عن 6 أحرف');
      return;
    }

    setPostOrderAuthBusy(true);
    try {
      await loginWithEmail(
        postOrderEmail.trim(),
        postOrderPassword,
        order.customerName,
        order.customerPhone,
        true
      );
      setPostOrderAccountLinked(true);
      setStatusAnnouncement('تم إنشاء حسابك وربط طلبك برقم الموبايل بنجاح');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setPostOrderAuthError('هذا البريد مسجل بالفعل — يمكنك تسجيل الدخول به.');
      } else {
        setPostOrderAuthError('تعذر إنشاء الحساب حالياً، تأكد من البريد وكلمة المرور.');
      }
    } finally {
      setPostOrderAuthBusy(false);
    }
  };

  const handlePostOrderGoogleSignup = async () => {
    if (postOrderAuthBusy) return;
    setPostOrderAuthError(null);
    setPostOrderAuthBusy(true);
    try {
      await loginWithGoogle();
      await updateProfileDetails({
        displayName: order.customerName,
        phoneNumber: order.customerPhone,
      }).catch(() => {});
      setPostOrderAccountLinked(true);
      setStatusAnnouncement('تم حفظ الطلب بحساب جوجل بنجاح');
    } catch {
      setPostOrderAuthError('تعذر المتابعة بحساب جوجل، يمكنك المحاولة مرة أخرى.');
    } finally {
      setPostOrderAuthBusy(false);
    }
  };

  useEffect(() => {
    if (currentUser?.uid && order.customerPhone) {
      linkGuestOrdersToAccount(currentUser.uid, order.customerPhone);
    }
  }, [currentUser?.uid, order.customerPhone]);

  return (
    <div className="max-w-[1140px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-24 space-y-5">
      {/* Live Screen Reader Status Region */}
      <div role="status" aria-live="polite" className="sr-only">
        {statusAnnouncement}
      </div>

      {/* Top Navigation & Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-[8px] bg-white border border-sand text-[15px] font-semibold text-ink"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? 'كتم صوت تنبيهات الطلب' : 'تفعيل صوت تنبيهات الطلب'}
            aria-pressed={soundEnabled}
            className="min-w-[44px] min-h-[44px] px-3 rounded-[8px] bg-white border border-sand text-[13px] font-semibold text-ink flex items-center gap-1.5"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-brand" />
                <span className="hidden sm:inline">التنبيه الصوتي مفعّل</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-ink-muted" />
                <span className="hidden sm:inline">التنبيه الصوتي مكتوم</span>
              </>
            )}
          </button>

          {isAdmin && onSwitchToAdminForOrder && (
            <button
              type="button"
              onClick={() => onSwitchToAdminForOrder(order)}
              className="min-h-[44px] px-3.5 rounded-[8px] bg-brand-deep text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>إدارة الطلب في لوحة الأدمن</span>
            </button>
          )}
        </div>
      </div>

      <h1 className="font-display text-[26px] sm:text-[34px] text-ink">
        تتبع تذكرة طلبك
      </h1>

      {/* Horizontal Progress Steps (when not cancelled/rejected) */}
      {order.status !== 'cancelled' && order.status !== 'rejected' && (
        <section
          aria-label="مراحل تقدم الطلب"
          className="bg-white rounded-[14px] border border-sand p-4 sm:p-5"
        >
          <div className="grid grid-cols-5 gap-2">
            {PROGRESS_STEPS.map((step, idx) => {
              const isCompleted = idx <= currentStepIndex;
              const isCurrent = idx === currentStepIndex;
              return (
                <div key={step.id} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold border ${
                      isCompleted
                        ? 'bg-brand text-white border-brand'
                        : 'bg-paper text-ink-muted border-sand'
                    }`}
                  >
                    {idx < currentStepIndex ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span
                    className={`text-[13px] leading-tight ${
                      isCurrent
                        ? 'font-bold text-brand'
                        : isCompleted
                        ? 'font-semibold text-ink'
                        : 'text-ink-muted'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
          {order.statusNotes && (
            <div className="mt-4 pt-3 border-t border-sand flex items-center gap-2 text-[15px] text-ink font-medium">
              <Clock className="w-4 h-4 text-brand shrink-0" />
              <span>{order.statusNotes}</span>
            </div>
          )}
        </section>
      )}

      {/* Main Two-Column Layout: Kitchen Order Ticket + Live Map & Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Start Column: Signature Kitchen Order Ticket */}
        <div className="lg:col-span-5 space-y-4">
          {order.status !== 'cancelled' && order.status !== 'rejected' && (
            order.deliveryFeeSetByAdmin ? (
              <div className="p-3.5 rounded-[12px] bg-brand-light border border-brand/30 text-[13px] text-brand space-y-0.5">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    تم تأكيد الطلب وتحديد سعر التوصيل: {order.deliveryFee} ج.م
                  </span>
                </div>
                <div className="text-ink font-semibold">
                  الإجمالي النهائي المطلوب عند الاستلام: {order.total} ج.م
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-[12px] bg-warning-light border border-warning/30 text-[13px] text-ink space-y-0.5">
                <div className="font-bold text-warning flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>بانتظار تأكيد الطلب وتحديد سعر التوصيل</span>
                </div>
                <p className="text-ink-secondary">
                  تراجع الإدارة طلبك الآن، وسيظهر لك سعر التوصيل والإجمالي النهائي هنا فور التأكيد.
                </p>
              </div>
            )
          )}

          <KitchenOrderTicket order={order} mode="tracking" />

          {/* Order Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onReorder(order)}
              className="flex-1 min-h-[44px] px-4 rounded-[8px] bg-white border border-sand text-ink font-semibold text-[15px] flex items-center justify-center gap-2 active:bg-paper"
            >
              <RotateCcw className="w-4 h-4 text-brand" />
              <span>إعادة طلب نفس التذكرة</span>
            </button>

            {canCustomerCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelOrder}
                className="min-h-[44px] px-4 rounded-[8px] bg-hibiscus-light border border-hibiscus/30 text-hibiscus font-semibold text-[15px] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>{cancelling ? 'جارٍ الإلغاء...' : 'إلغاء الطلب'}</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-[12px] border border-sand p-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="text-ink">
              <span className="font-bold">للشكاوى ({COMPLAINTS_CONTACT.name}): </span>
              <a
                href={COMPLAINTS_CONTACT.telHref}
                dir="ltr"
                className="font-mono font-bold text-brand hover:underline"
              >
                {COMPLAINTS_CONTACT.phone}
              </a>
            </div>
            <a
              href={`${COMPLAINTS_CONTACT.whatsappUrl}?text=${encodeURIComponent(
                `شكوى بخصوص الطلب رقم ${order.orderNumber}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand font-bold hover:underline"
            >
              واتساب الشكاوى
            </a>
          </div>

          {/* Post-Order Account Creation Card (Shown strictly AFTER order placement for guests) */}
          {!currentUser && !dismissPostOrderSignup && !postOrderAccountLinked && (
            <section
              aria-label="حفظ الطلب وإنشاء حساب"
              className="bg-white rounded-[14px] border border-brand/30 p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-[8px] bg-brand-light text-brand flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-bold text-ink">
                      احفظ طلبك واطلب أسرع في المرة القادمة (اختياري)
                    </h2>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                      طلبك مسجّل بالفعل برقم{' '}
                      <span dir="ltr" className="font-mono font-bold text-ink">
                        {order.customerPhone}
                      </span>{' '}
                      — أنشئ حسابك لمتابعة كل طلباتك ومكافآتك من أي جهاز.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissPostOrderSignup(true)}
                  className="text-[12px] font-semibold text-ink-muted hover:text-ink px-2 py-1 shrink-0"
                >
                  لاحقاً
                </button>
              </div>

              {postOrderAuthError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-[8px] bg-hibiscus-light border border-hibiscus/30 text-[13px] text-hibiscus"
                >
                  {postOrderAuthError}
                </div>
              )}

              <form onSubmit={handlePostOrderEmailSignup} className="space-y-2.5">
                <div className="relative">
                  <Mail className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={postOrderEmail}
                    onChange={(e) => setPostOrderEmail(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="name@example.com"
                    className="w-full ps-10 pe-3.5 min-h-[44px] bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink text-end focus:outline-none focus:border-brand scroll-mb-24"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    minLength={6}
                    value={postOrderPassword}
                    onChange={(e) => setPostOrderPassword(e.target.value)}
                    onFocus={handleInputFocus}
                    placeholder="كلمة مرور الحساب (6 أحرف على الأقل)"
                    className="w-full ps-10 pe-3.5 min-h-[44px] bg-paper focus:bg-white rounded-[8px] border border-sand text-[16px] text-ink text-end focus:outline-none focus:border-brand scroll-mb-24"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="submit"
                    disabled={postOrderAuthBusy}
                    className="flex-1 min-h-[44px] px-4 rounded-[8px] bg-brand text-white text-[14px] font-bold disabled:opacity-50"
                  >
                    {postOrderAuthBusy ? 'جارٍ الحفظ...' : 'إنشاء حساب وحفظ الطلب'}
                  </button>
                  <button
                    type="button"
                    disabled={postOrderAuthBusy}
                    onClick={handlePostOrderGoogleSignup}
                    className="min-h-[44px] px-4 rounded-[8px] bg-paper border border-sand text-ink text-[13px] font-bold hover:bg-brand-light disabled:opacity-50"
                  >
                    المتابعة بجوجل
                  </button>
                </div>
              </form>
            </section>
          )}

          {postOrderAccountLinked && (
            <div className="bg-brand-light border border-brand/30 rounded-[12px] p-3.5 flex items-center gap-2 text-[13px] font-bold text-brand">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>تم ربط طلبك بنجاح بحسابك ورقم هاتفك {order.customerPhone}.</span>
            </div>
          )}
        </div>

        {/* End Column: Detailed Status Timeline */}
        <div className="lg:col-span-7 space-y-5">
          {order.status === 'delivered' && (
            <section
              aria-label="تقييم الطلب"
              className="bg-white rounded-[14px] border border-brand/40 p-4 sm:p-5 space-y-3"
            >
              {existingReview ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[15px] font-extrabold text-brand">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>شكراً لتقييمك الطلب!</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              s <= existingReview.rating
                                ? 'fill-warning text-warning'
                                : 'text-sand'
                            }`}
                          />
                        ))}
                      </div>
                      <span>({existingReview.rating}/5)</span>
                    </div>
                    {existingReview.comment && (
                      <p className="text-[13px] text-ink-secondary">
                        «{existingReview.comment}»
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-ink flex items-center gap-2">
                      <Star className="w-5 h-5 fill-warning text-warning shrink-0" />
                      <span>كيف كانت تجربتك مع الطلب؟</span>
                    </h2>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                      تم تسليم طلبك بنجاح — قيّم جودة المنتجات والتوصيل والخدمة لمساعدة عملاء فاقوس.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsReviewModalOpen(true)}
                    className="min-h-[44px] px-5 py-2 rounded-[10px] bg-brand hover:bg-brand-deep text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Star className="w-4 h-4 fill-white" />
                    <span>تقييم الطلب الآن</span>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Detailed Status Timeline */}
          <OrderStatusTimeline order={order} />
        </div>
      </div>

      <OrderReviewModal
        order={isReviewModalOpen ? order : null}
        onClose={() => setIsReviewModalOpen(false)}
        onSubmitted={(saved) => {
          setExistingReview(saved);
          setIsReviewModalOpen(false);
          setStatusAnnouncement('تم حفظ تقييمك للطلب بنجاح');
        }}
      />
    </div>
  );
};
