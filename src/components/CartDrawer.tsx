import React from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowLeft,
  Check,
  Bike,
  Store as StoreIcon,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

interface CartDrawerProps {
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onProceedToCheckout }) => {
  const {
    items,
    storesInCart,
    isMultiStore,
    subtotal,
    baseDeliveryFee,
    deliveryFee,
    isTenEgpDeliveryPromoActive,
    isEligibleForFirstOrderFreeDelivery,
    isFirstOrderFreeDeliveryApplied,
    total,
    totalItemsCount,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    updateQuantity,
    removeStoreFromCart,
    clearCart,
  } = useCart();

  const dialogRef = useDialogAccessibility(isCartDrawerOpen, () =>
    setIsCartDrawerOpen(false)
  );

  if (!isCartDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink/60">
      <div
        className="absolute inset-0"
        onClick={() => setIsCartDrawerOpen(false)}
      />

      <div className="fixed inset-y-0 end-0 max-w-full flex">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
          tabIndex={-1}
          className="w-screen max-w-full sm:max-w-md bg-white flex flex-col justify-between border-s border-sand h-[100dvh]"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-sand flex items-center justify-between bg-paper pt-safe">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-[8px] bg-brand-light text-brand flex items-center justify-center font-bold shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 id="cart-drawer-title" className="text-[17px] font-bold text-ink truncate">
                  سلة المشتريات
                </h2>
                {storesInCart.length > 0 && (
                  <p className="text-[13px] text-brand font-semibold truncate">
                    {isMultiStore
                      ? `طلب مجمّع (${storesInCart.length} متاجر)`
                      : `من: ${storesInCart[0]?.name || ''}`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  aria-label="إفراغ السلة بالكامل"
                  className="min-w-[44px] min-h-[44px] text-hibiscus hover:bg-hibiscus-light rounded-[8px] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(false)}
                aria-label="إغلاق السلة"
                className="min-w-[44px] min-h-[44px] text-ink-muted hover:text-ink rounded-[8px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Cart Items */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {items.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-paper text-ink-muted flex items-center justify-center mx-auto border border-sand">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-[17px] font-bold text-ink">لا توجد منتجات في السلة</h3>
                  <p className="text-[15px] text-ink-muted max-w-xs mx-auto">
                    تصفّح المحلات المفتوحة في فاقوس وأضف وجباتك أو مقاضي البيت.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartDrawerOpen(false)}
                  className="px-6 min-h-[44px] bg-brand text-white text-[15px] font-semibold rounded-[8px]"
                >
                  تصفّح المحلات المفتوحة
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {storesInCart.map((store) => {
                    const storeItems = items.filter(
                      (it) => (it.store?.id || it.product.storeId) === store.id
                    );

                    return (
                      <div
                        key={store.id}
                        className="bg-paper border border-sand rounded-[14px] p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-sand">
                          <div className="flex items-center gap-2">
                            <StoreIcon className="w-4 h-4 text-brand shrink-0" />
                            <span className="text-[15px] font-bold text-ink truncate max-w-[170px]">
                              {store.name}
                            </span>
                            <span className="text-[13px] px-2 py-0.5 rounded-full bg-brand-light text-brand font-bold">
                              {store.itemsCount}
                            </span>
                          </div>

                          {storesInCart.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeStoreFromCart(store.id)}
                              className="text-[13px] text-hibiscus font-semibold min-h-[36px] px-2"
                            >
                              حذف المتجر
                            </button>
                          )}
                        </div>

                        <div className="space-y-2.5">
                          {storeItems.map((item) => (
                            <div
                              key={item.id}
                              className="p-2.5 bg-white border border-sand rounded-[8px] flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                <img
                                  src={item.product.image || '/placeholders/product.svg'}
                                  alt={item.product.name}
                                  width={48}
                                  height={48}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src =
                                      '/placeholders/product.svg';
                                  }}
                                  className="w-12 h-12 rounded-[8px] object-cover shrink-0 bg-paper"
                                />
                                <div className="min-w-0 flex-1">
                                  <h4 className="text-[15px] font-bold text-ink truncate">
                                    {item.product.name}
                                  </h4>
                                  <div className="text-[15px] font-bold text-brand mt-0.5">
                                    {item.totalPrice} ج.م
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center bg-paper border border-sand rounded-[8px] p-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                  aria-label={`إنقاص كمية ${item.product.name}`}
                                  className="min-w-[40px] min-h-[40px] rounded-[8px] flex items-center justify-center text-ink"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-7 text-center text-[15px] font-bold text-ink tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                  aria-label={`زيادة كمية ${item.product.name}`}
                                  className="min-w-[40px] min-h-[40px] rounded-[8px] flex items-center justify-center text-ink"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 1-Day 10 EGP Faqous Delivery Promo or First-Order Free Delivery Banner */}
                {isTenEgpDeliveryPromoActive ? (
                  <div className="pt-1">
                    <div className="p-3 bg-brand-light border border-brand rounded-[10px] flex items-center gap-2.5 text-[13px] text-brand font-bold">
                      <div className="w-7 h-7 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </div>
                      <span>
                        عرض اليوم فقط! التوصيل <strong>10 ج.م</strong> لأي مكان داخل فاقوس (لمدة يوم واحد)
                      </span>
                    </div>
                  </div>
                ) : (
                  isEligibleForFirstOrderFreeDelivery &&
                  isFirstOrderFreeDeliveryApplied && (
                    <div className="pt-1">
                      <div className="p-3 bg-brand-light border border-brand rounded-[10px] flex items-center gap-2.5 text-[13px] text-brand font-bold">
                        <div className="w-7 h-7 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
                          <Check className="w-4 h-4" />
                        </div>
                        <span>
                          مبروك! حصلت على <strong>توصيل مجاني</strong> لأول أوردر لك (لمرة واحدة فقط)
                        </span>
                      </div>
                    </div>
                  )
                )}
              </>
            )}
          </div>

          {/* Footer Summary */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 bg-paper border-t border-sand space-y-3.5 pb-safe">
              <div className="space-y-1.5 text-[15px] text-ink-muted">
                <div className="flex justify-between">
                  <span>المجموع الفرعي ({totalItemsCount} عناصر):</span>
                  <span className="font-bold text-ink tabular-nums">{subtotal} ج.م</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1">
                    <Bike className="w-3.5 h-3.5 text-brand" />
                    <span>رسوم التوصيل:</span>
                  </span>
                  <span className="font-bold text-ink tabular-nums">
                    {isTenEgpDeliveryPromoActive ? (
                      <span>
                        {baseDeliveryFee > deliveryFee && (
                          <span className="line-through text-ink-muted text-[13px] me-1.5">
                            {baseDeliveryFee} ج.م
                          </span>
                        )}
                        <span className="text-brand">{deliveryFee} ج.م (عرض اليوم)</span>
                      </span>
                    ) : isFirstOrderFreeDeliveryApplied ? (
                      <span>
                        {baseDeliveryFee > 0 && (
                          <span className="line-through text-ink-muted text-[13px] me-1.5">
                            {baseDeliveryFee} ج.م
                          </span>
                        )}
                        <span className="text-brand">مجاني (أول طلب)</span>
                      </span>
                    ) : deliveryFee === 0 ? (
                      'مجاني'
                    ) : (
                      `${deliveryFee} ج.م`
                    )}
                  </span>
                </div>

                <div className="pt-2 border-t border-sand flex justify-between text-[17px] font-bold text-ink tabular-nums">
                  <span>الإجمالي الكلي:</span>
                  <span className="text-brand">{total} ج.م</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsCartDrawerOpen(false);
                  onProceedToCheckout();
                }}
                className="w-full min-h-[48px] px-4 bg-brand active:bg-brand-deep text-white font-bold rounded-[8px] flex items-center justify-between gap-2 text-[15px]"
              >
                <span>متابعة لإصدار التذكرة</span>
                <div className="flex items-center gap-1 font-bold shrink-0 tabular-nums">
                  <span>{total} ج.م</span>
                  <ArrowLeft className="w-4 h-4 ms-1" />
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
