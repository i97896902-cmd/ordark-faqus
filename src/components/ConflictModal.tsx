import React from 'react';
import { ShoppingBag, Bike, X, CheckCircle2 } from 'lucide-react';
import { useCart } from '../context/CartContext';

export const ConflictModal: React.FC = () => {
  const {
    multiStoreNotification,
    clearMultiStoreNotification,
    storesInCart,
    setIsCartDrawerOpen,
  } = useCart();

  if (!multiStoreNotification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 start-4 end-4 sm:start-6 sm:w-96 z-50"
    >
      <div className="bg-brand-deep text-white rounded-[14px] p-4 border border-sand flex items-start gap-3">
        <div className="w-9 h-9 rounded-[8px] bg-warning-light text-ink flex items-center justify-center font-bold shrink-0 mt-0.5">
          <Bike className="w-5 h-5" />
        </div>

        <div className="flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-warning-light text-[13px] font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>طلب مجمّع من عدة متاجر</span>
          </div>
          <p className="text-[13px] text-paper font-medium">
            {multiStoreNotification}
          </p>
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                clearMultiStoreNotification();
                setIsCartDrawerOpen(true);
              }}
              className="min-h-[40px] px-3 bg-warning-light text-ink text-[13px] font-bold rounded-[8px] flex items-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>عرض السلة ({storesInCart.length} متاجر)</span>
            </button>
            <button
              type="button"
              onClick={clearMultiStoreNotification}
              className="min-h-[40px] px-2.5 text-paper hover:text-white text-[13px] font-medium"
            >
              متابعة التسوق
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={clearMultiStoreNotification}
          aria-label="إغلاق الإشعار"
          className="min-w-[40px] min-h-[40px] text-paper hover:text-white rounded-[8px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
