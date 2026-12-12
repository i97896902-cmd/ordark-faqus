import React from 'react';
import { Plus } from 'lucide-react';
import { Product } from '../types';
import { useDiscounts } from '../context/DiscountContext';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const { getProductPricing } = useDiscounts();
  const pricing = getProductPricing(product);

  const isUnavailable = product.isAvailable === false;
  const hasOptions = Boolean(product.optionGroups && product.optionGroups.length > 0);
  const hasDiscount = pricing.hasDiscount && pricing.discountPercent > 0;
  const discountPercent = pricing.discountPercent;
  const finalPrice = pricing.finalPrice;
  const originalPrice = pricing.originalPrice;

  return (
    <article
      className={`bg-white rounded-[14px] p-3.5 border border-sand flex flex-col justify-between gap-3 ${
        isUnavailable ? 'opacity-75' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`عرض تفاصيل ${product.name}`}
        className="w-full text-start flex flex-col gap-1.5 focus:outline-none cursor-pointer"
      >
        {/* Product Header */}
        <div className="flex items-start justify-between gap-2 w-full">
          <h4 className="text-[15px] font-bold text-ink line-clamp-2 leading-snug">
            {product.name}
          </h4>
          <div className="flex items-center gap-1.5 shrink-0">
            {isUnavailable ? (
              <span className="px-2 py-0.5 rounded-full bg-sand/70 text-ink-muted text-[12px] font-bold">
                نفد حالياً
              </span>
            ) : (
              hasDiscount && (
                <span className="px-2.5 py-0.5 rounded-full bg-hibiscus text-white text-[12px] font-bold tabular-nums">
                  خصم {discountPercent}%
                </span>
              )
            )}
          </div>
        </div>

        {product.description && (
          <p className="text-[13px] text-ink-muted line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        )}
      </button>

      {/* Price & Add to Cart Button (>= 44px height) */}
      <div className="pt-2.5 border-t border-sand flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
          <span
            className={`text-[17px] font-bold ${
              hasDiscount ? 'text-hibiscus' : 'text-ink'
            }`}
          >
            {finalPrice}
          </span>
          <span className="text-[13px] font-medium text-ink-muted">ج.م</span>
          {hasDiscount && (
            <span className="text-[13px] text-ink-muted line-through ms-1">
              {originalPrice} ج.م
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={isUnavailable}
          onClick={() => onSelect(product)}
          aria-label={
            hasOptions ? `اختيار إضافات ${product.name}` : `أضف ${product.name} للسلة`
          }
          className="min-h-[44px] px-4 bg-brand active:bg-brand-deep text-white text-[13px] font-semibold rounded-[8px] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{hasOptions ? 'اختر الحجم' : 'أضف للسلة'}</span>
        </button>
      </div>
    </article>
  );
};
