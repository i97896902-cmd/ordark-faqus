import React from 'react';
import { Plus } from 'lucide-react';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const hasOptions = Boolean(product.optionGroups && product.optionGroups.length > 0);
  const hasDiscount =
    typeof product.originalPrice === 'number' && product.originalPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round(
        (((product.originalPrice as number) - product.price) /
          (product.originalPrice as number)) *
          100
      )
    : 0;

  return (
    <article className="bg-white rounded-[14px] p-3.5 border border-sand flex flex-col justify-between gap-3">
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`عرض تفاصيل ${product.name}`}
        className="w-full text-start flex gap-3.5 items-start focus:outline-none"
      >
        {/* Product Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h4 className="text-[15px] font-bold text-ink line-clamp-1">
              {product.name}
            </h4>
            {hasDiscount && (
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-hibiscus text-white text-[13px] font-semibold">
                -{discountPercent}%
              </span>
            )}
          </div>

          <p className="text-[13px] text-ink-muted line-clamp-2">
            {product.description}
          </p>
        </div>

        {/* Product Image with fixed aspect ratio */}
        <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[8px] overflow-hidden shrink-0 bg-paper border border-sand aspect-square">
          <img
            src={product.image || '/placeholders/product.svg'}
            alt={product.name}
            width={96}
            height={96}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== window.location.origin + '/placeholders/product.svg') {
                target.src = '/placeholders/product.svg';
              }
            }}
            className="w-full h-full object-cover"
          />
          {!product.isAvailable && (
            <div className="absolute inset-0 bg-ink/75 flex items-center justify-center text-white text-[13px] font-semibold">
              نفد حالياً
            </div>
          )}
        </div>
      </button>

      {/* Price & Add to Cart Button (>= 44px height) */}
      <div className="pt-2.5 border-t border-sand flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`text-[17px] font-bold ${
              hasDiscount ? 'text-hibiscus' : 'text-ink'
            }`}
          >
            {product.price}
          </span>
          <span className="text-[13px] font-medium text-ink-muted">ج.م</span>
          {hasDiscount && (
            <span className="text-[13px] text-ink-muted line-through ms-1">
              {product.originalPrice} ج.م
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!product.isAvailable}
          onClick={() => onSelect(product)}
          aria-label={
            hasOptions ? `اختيار إضافات ${product.name}` : `أضف ${product.name} للسلة`
          }
          className="min-h-[44px] px-4 bg-brand active:bg-brand-deep text-white text-[13px] font-semibold rounded-[8px] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{hasOptions ? 'اختر الحجم' : 'أضف للسلة'}</span>
        </button>
      </div>
    </article>
  );
};
