import { Product, Store } from '../types';

export function normalizeArabicSearch(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ProductSearchHit {
  product: Product;
  store?: Store;
  score: number;
}

export function searchCatalogProducts(
  products: Product[],
  stores: Store[],
  rawQuery: string,
  limitCount = 36
): ProductSearchHit[] {
  const q = normalizeArabicSearch(rawQuery);
  if (!q) return [];

  const tokens = q.split(' ').filter(Boolean);
  const storeMap = new Map<string, Store>();
  for (const s of stores) {
    if (s.status !== 'suspended') {
      storeMap.set(s.id, s);
    }
  }

  const hits: ProductSearchHit[] = [];

  for (const product of products) {
    const store = storeMap.get(product.storeId);
    if (stores.length > 0 && !store) continue;

    const normName = normalizeArabicSearch(product.name);
    const normCat = normalizeArabicSearch(product.category || '');
    const normDesc = normalizeArabicSearch(product.description || '');
    const combined = `${normName} ${normCat} ${normDesc}`;

    const matchesAllTokens = tokens.every((tok) => combined.includes(tok));
    if (!matchesAllTokens) continue;

    let score = 0;
    if (normName === q) score += 100;
    else if (normName.startsWith(q)) score += 60;
    else if (normName.includes(q)) score += 40;
    if (normCat.includes(q)) score += 15;
    if (normDesc.includes(q)) score += 5;
    if (store?.isOpen && store.status === 'active') score += 10;

    hits.push({ product, store, score });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.product.price - b.product.price;
  });

  return hits.slice(0, limitCount);
}
