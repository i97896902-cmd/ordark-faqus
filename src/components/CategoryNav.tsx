import React from 'react';
import {
  Utensils,
  Coffee,
  ShoppingBasket,
  Croissant,
  Pill,
  Apple,
  LayoutGrid,
} from 'lucide-react';
import { StoreCategory } from '../types';

interface CategoryItem {
  id: StoreCategory | 'all';
  nameAr: string;
  icon: React.ElementType;
}

const CATEGORIES: CategoryItem[] = [
  { id: 'all', nameAr: 'الكل', icon: LayoutGrid },
  { id: 'restaurant', nameAr: 'مطاعم ومشويات', icon: Utensils },
  { id: 'cafe', nameAr: 'كافيهات وعصائر', icon: Coffee },
  { id: 'bakery', nameAr: 'حلويات ومخابز', icon: Croissant },
  { id: 'supermarket', nameAr: 'سوبر ماركت', icon: ShoppingBasket },
  { id: 'grocery', nameAr: 'خضروات وفواكه', icon: Apple },
  { id: 'pharmacy', nameAr: 'صيدليات', icon: Pill },
];

interface CategoryNavProps {
  selectedCategory: StoreCategory | 'all';
  onSelectCategory: (cat: StoreCategory | 'all') => void;
}

export const CategoryNav: React.FC<CategoryNavProps> = ({
  selectedCategory,
  onSelectCategory,
}) => {
  return (
    <nav aria-label="أقسام المتاجر" className="py-1">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              aria-pressed={isSelected}
              className={`flex items-center gap-2 px-3.5 min-h-[44px] rounded-[8px] border text-[15px] font-semibold transition-colors shrink-0 ${
                isSelected
                  ? 'bg-brand text-white border-brand'
                  : 'bg-white text-ink border-sand active:bg-paper'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">{cat.nameAr}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
