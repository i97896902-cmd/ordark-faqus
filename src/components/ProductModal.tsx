import React, { useState } from 'react';
import { X, Plus, Minus, ShoppingBag, Check } from 'lucide-react';
import { Product, Store, ProductOptionItem } from '../types';
import { useCart } from '../context/CartContext';
import { useDiscounts } from '../context/DiscountContext';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useInputFocusScroll, useVisualViewport } from '../hooks/useVisualViewport';
import { roundCurrencyEgp } from '../../shared';

interface ProductModalProps {
  product: Product | null;
  store: Store | null;
  onClose: () => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  store,
  onClose,
}) => {
  const { addToCart, setIsCartDrawerOpen } = useCart();
  const { getProductPricing } = useDiscounts();
  const isOpen = Boolean(product && store);
  const dialogRef = useDialogAccessibility(isOpen, onClose);
  const { viewportHeight } = useVisualViewport(isOpen);
  const handleInputFocus = useInputFocusScroll();

  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<{
    [groupName: string]: ProductOptionItem;
  }>({});
  const [selectedAddons, setSelectedAddons] = useState<{
    [groupName: string]: ProductOptionItem[];
  }>({});
  const [notes, setNotes] = useState('');

  if (!product || !store) return null;

  const handleSingleOptionSelect = (groupName: string, item: ProductOptionItem) => {
    setSelectedOptions((prev) => ({
      ...prev,
      [groupName]: item,
    }));
  };

  const handleAddonToggle = (groupName: string, item: ProductOptionItem) => {
    setSelectedAddons((prev) => {
      const currentList = prev[groupName] || [];
      const exists = currentList.some((i) => i.id === item.id);
      const updated = exists
        ? currentList.filter((i) => i.id !== item.id)
        : [...currentList, item];
      return {
        ...prev,
        [groupName]: updated,
      };
    });
  };

  let optionsExtraCost = 0;
  Object.values(selectedOptions).forEach((item) => {
    optionsExtraCost += item.price;
  });
  Object.values(selectedAddons).forEach((list) => {
    list.forEach((item) => {
      optionsExtraCost += item.price;
    });
  });

  const pricing = getProductPricing(product);
  const originalUnitPrice = roundCurrencyEgp(pricing.originalPrice + optionsExtraCost);
  const unitPrice = roundCurrencyEgp(pricing.finalPrice + optionsExtraCost);
  const totalPrice = roundCurrencyEgp(unitPrice * quantity);
  const totalOriginalPrice = roundCurrencyEgp(originalUnitPrice * quantity);
  const totalSavings = roundCurrencyEgp(Math.max(0, totalOriginalPrice - totalPrice));

  const handleAddToCart = () => {
    const flatOptions: { groupName: string; itemName: string; price: number }[] = [];

    Object.entries(selectedOptions).forEach(([groupName, item]) => {
      flatOptions.push({
        groupName,
        itemName: item.name,
        price: item.price,
      });
    });

    Object.entries(selectedAddons).forEach(([groupName, list]) => {
      list.forEach((item) => {
        flatOptions.push({
          groupName,
          itemName: item.name,
          price: item.price,
        });
      });
    });

    const success = addToCart({
      product,
      store,
      quantity,
      selectedOptions: flatOptions,
      customerNotes: notes.trim() || undefined,
    });

    if (success) {
      onClose();
      setIsCartDrawerOpen(true);
    }
  };

  const modalMaxHeight = isOpen ? Math.max(300, Math.round(viewportHeight - 20)) : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-ink/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
        tabIndex={-1}
        style={modalMaxHeight ? { maxHeight: `${modalMaxHeight}px` } : undefined}
        className="relative w-full max-w-lg bg-white rounded-[14px] overflow-hidden border border-sand flex flex-col max-h-[90dvh]"
      >
        {/* Compact Product Header (no image) */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-paper border-b border-sand flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <span className="text-[12px] sm:text-[13px] font-semibold text-brand block truncate">
              {product.category}
            </span>
            <h2
              id="product-modal-title"
              className="text-[17px] sm:text-[20px] font-bold text-ink line-clamp-2 mt-0.5"
            >
              {product.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تفاصيل المنتج"
            className="min-w-[44px] min-h-[44px] rounded-[8px] bg-white text-ink border border-sand flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content with bottom clearance for footer & soft keyboard */}
        <div className="p-4 sm:p-5 pb-20 sm:pb-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-sand/60">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span
                className={`text-[20px] font-bold ${
                  pricing.hasDiscount ? 'text-hibiscus' : 'text-ink'
                }`}
              >
                {pricing.finalPrice} ج.م
              </span>
              {pricing.hasDiscount && (
                <span className="text-[14px] text-ink-muted line-through">
                  {pricing.originalPrice} ج.م
                </span>
              )}
            </div>
            {pricing.hasDiscount && (
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-hibiscus text-white text-[12px] font-bold tabular-nums">
                  خصم {pricing.discountPercent}%
                </span>
                {totalSavings > 0 && (
                  <span className="text-[12px] font-bold text-brand tabular-nums">
                    وفرت {totalSavings} ج.م
                  </span>
                )}
              </div>
            )}
          </div>
          <p className="text-[15px] text-ink-muted">{product.description}</p>

          {product.optionGroups?.map((group) => {
            const isSingleChoice =
              group.required && (!group.maxSelect || group.maxSelect === 1);

            return (
              <div key={group.id} className="space-y-3 pt-3 border-t border-sand">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-bold text-ink">{group.name}</h3>
                  <span className="text-[13px] font-semibold text-ink-muted">
                    {group.required ? 'مطلوب' : 'اختياري'}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.items.map((item) => {
                    const isSingleSelected = selectedOptions[group.name]?.id === item.id;
                    const isMultiSelected =
                      selectedAddons[group.name]?.some((i) => i.id === item.id) || false;
                    const selected = isSingleChoice ? isSingleSelected : isMultiSelected;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          isSingleChoice
                            ? handleSingleOptionSelect(group.name, item)
                            : handleAddonToggle(group.name, item)
                        }
                        className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-[8px] border text-start transition-colors ${
                          selected
                            ? 'border-brand bg-brand-light text-brand font-bold'
                            : 'border-sand text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                              selected
                                ? 'border-brand bg-brand text-white'
                                : 'border-sand'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                          </div>
                          <span className="text-[15px]">{item.name}</span>
                        </div>
                        <span className="text-[13px] font-semibold">
                          {item.price > 0 ? `+${item.price} ج.م` : 'مجاناً'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="space-y-1.5 pt-3 border-t border-sand">
            <label
              htmlFor="product-modal-notes"
              className="text-[13px] font-bold text-ink block"
            >
              ملاحظات خاصة للمطعم (اختياري)
            </label>
            <input
              id="product-modal-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onFocus={handleInputFocus}
              placeholder="مثال: بدون بصل، ثوم إضافي، الصلصة على جنب..."
              className="w-full px-3 min-h-[44px] bg-paper border border-sand rounded-[8px] text-[16px] text-ink focus:outline-none focus:border-brand focus:bg-white scroll-mb-28"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-paper border-t border-sand flex items-center gap-3 shrink-0 pb-safe">
          <div className="flex items-center bg-white border border-sand rounded-[8px] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="إنقاص الكمية"
              className="min-w-[44px] min-h-[44px] rounded-[8px] flex items-center justify-center text-ink"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center text-[15px] font-bold text-ink tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="زيادة الكمية"
              className="min-w-[44px] min-h-[44px] rounded-[8px] flex items-center justify-center text-ink"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddToCart}
            className="flex-1 min-h-[48px] px-4 bg-brand active:bg-brand-deep text-white font-bold rounded-[8px] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="text-[15px]">أضف للسلة</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 tabular-nums">
              {totalSavings > 0 && (
                <span className="text-[12px] text-white/75 line-through font-medium">
                  {totalOriginalPrice} ج.م
                </span>
              )}
              <span className="font-bold text-[17px]">{totalPrice} ج.م</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
