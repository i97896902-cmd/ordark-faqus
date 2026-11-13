import React, { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowLeft,
  Tag,
  Check,
  AlertCircle,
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
    deliveryFee,
    discountAmount,
    total,
    totalItemsCount,
    appliedCoupon,
    couponError,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    updateQuantity,
    removeStoreFromCart,
    clearCart,
    applyPromoCode,
    removePromoCode,
  } = useCart();

  const dialogRef = useDialogAccessibility(isCartDrawerOpen, () =>
    setIsCartDrawerOpen(false)
  );

  const [promoInput, setPromoInput] = useState('');
  const [applying, setApplying] = useState(false);

  if (!isCartDrawerOpen) return null;

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setApplying(true);
    await applyPromoCode(promoInput.trim());
    setApplying(false);
  };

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

                {/* Promo Code Form */}
                <div className="pt-2">
                  {!appliedCoupon ? (
                    <form onSubmit={handleApplyPromo} className="space-y-1.5">
                      <label htmlFor="cart-promo-input" className="sr-only">
                        كود الخصم
                      </label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="cart-promo-input"
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                            placeholder="كود الخصم (مثل: FAQOUS20)"
                            className="w-full ps-9 pe-3 min-h-[44px] bg-paper border border-sand rounded-[8px] text-[15px] uppercase font-mono focus:outline-none focus:border-brand"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={applying || !promoInput.trim()}
                          className="px-4 min-h-[44px] bg-ink text-white text-[15px] font-semibold rounded-[8px] disabled:opacity-40 shrink-0"
                        >
                          {applying ? '...' : 'تطبيق'}
                        </button>
                      </div>
                      {couponError && (
                        <div
                          role="alert"
                          className="text-[13px] text-hibiscus flex items-center gap-1 font-medium"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{couponError}</span>
                        </div>
                      )}
                    </form>
                  ) : (
                    <div className="p-3 bg-brand-light border border-brand rounded-[8px] flex items-center justify-between text-[13px] text-brand font-semibold">
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>
                          الكوبون المفعّل:{' '}
                          <span className="font-mono font-bold">{appliedCoupon.code}</span> (
                          {appliedCoupon.discountPercent}% خصم)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={removePromoCode}
                        className="text-[13px] text-hibiscus underline px-2 py-1"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>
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
                    {deliveryFee === 0 ? 'مجاني' : `${deliveryFee} ج.م`}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex justify-between text-hibiscus font-bold tabular-nums">
                    <span>الخصم:</span>
                    <span>-{discountAmount} ج.م</span>
                  </div>
                )}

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
