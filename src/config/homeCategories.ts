import { Store, StoreCategory } from '../types';

export interface HomeCategoryTile {
  id: string;
  name: string;
  iconPath: string;
  filterType: 'category' | 'tag';
  value: string;
  fallbackLucide:
    | 'utensils'
    | 'coffee'
    | 'cake'
    | 'shopping-basket'
    | 'pizza'
    | 'drumstick'
    | 'cup-soda'
    | 'salad';
}

export const HOME_CATEGORY_TILES: HomeCategoryTile[] = [
  {
    id: 'restaurants',
    name: 'مطاعم',
    iconPath: '/categories/restaurants.webp',
    filterType: 'category',
    value: 'restaurant',
    fallbackLucide: 'utensils',
  },
  {
    id: 'cafes',
    name: 'كافيهات',
    iconPath: '/categories/cafes.webp',
    filterType: 'category',
    value: 'cafe',
    fallbackLucide: 'coffee',
  },
  {
    id: 'sweets',
    name: 'حلويات',
    iconPath: '/categories/sweets.webp',
    filterType: 'category',
    value: 'sweets',
    fallbackLucide: 'cake',
  },
  {
    id: 'supermarket',
    name: 'سوبر ماركت',
    iconPath: '/categories/supermarket.webp',
    filterType: 'category',
    value: 'supermarket',
    fallbackLucide: 'shopping-basket',
  },
  {
    id: 'pizza',
    name: 'بيتزا',
    iconPath: '/categories/pizza.webp',
    filterType: 'tag',
    value: 'بيتزا',
    fallbackLucide: 'pizza',
  },
  {
    id: 'fast-food',
    name: 'وجبات سريعة',
    iconPath: '/categories/fast-food.webp',
    filterType: 'tag',
    value: 'وجبات سريعة',
    fallbackLucide: 'drumstick',
  },
  {
    id: 'drinks',
    name: 'مشروبات',
    iconPath: '/categories/drinks.webp',
    filterType: 'tag',
    value: 'مشروبات',
    fallbackLucide: 'cup-soda',
  },
  {
    id: 'healthy',
    name: 'أكل صحي',
    iconPath: '/categories/healthy.webp',
    filterType: 'tag',
    value: 'أكل صحي',
    fallbackLucide: 'salad',
  },
];

export const STORE_PREDEFINED_TAGS: string[] = [
  'بيتزا',
  'وجبات سريعة',
  'مشروبات',
  'أكل صحي',
  'شاورما',
  'مشويات',
  'برجر',
  'حلويات',
];

export function doesStoreMatchTile(store: Store, tile: HomeCategoryTile): boolean {
  if (tile.filterType === 'category') {
    if (tile.value === 'sweets') {
      return (
        store.category === ('sweets' as StoreCategory) ||
        store.category === 'bakery' ||
        (store.tags || []).some((t) => t.includes('حلويات'))
      );
    }
    return store.category === tile.value;
  }

  const targetTag = tile.value.trim().toLowerCase();
  const storeTags = (store.tags || []).map((t) => t.trim().toLowerCase());
  if (storeTags.some((t) => t === targetTag || t.includes(targetTag))) {
    return true;
  }
  const textBlob = `${store.name} ${store.arabicName || ''} ${store.categoryNameAr || ''} ${
    store.description || ''
  }`.toLowerCase();
  return textBlob.includes(targetTag);
}

export const FAST_DELIVERY_CARD_CONFIG = {
  title: 'توصيل سريع\nلحد باب بيتك',
  subtitle: 'في أسرع وقت ممكن',
  ctaLabel: 'معرفة المزيد',
  targetPage: 'about',
  illustrationPath: '/illustrations/delivery-scooter.webp',
};

export interface HomeFeatureItem {
  id: string;
  label: string;
  icon: 'star' | 'gift' | 'headphones' | 'shield';
}

export const HOME_FEATURES_ITEMS: HomeFeatureItem[] = [
  {
    id: 'quality',
    label: 'جودة مضمونة',
    icon: 'star',
  },
  {
    id: 'offers',
    label: 'عروض حصرية',
    icon: 'gift',
  },
  {
    id: 'support',
    label: 'دعم فني متواصل',
    icon: 'headphones',
  },
  {
    id: 'payment',
    label: 'دفع آمن عند الاستلام',
    icon: 'shield',
  },
];
