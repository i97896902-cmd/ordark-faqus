import {
  collection,
  query,
  where,
  limit,
  startAfter,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  Query,
  QuerySnapshot,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db, isCurrentUserAdmin } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Product } from '../types';
import { INITIAL_PRODUCTS } from '../data/initialData';

const COLLECTION_NAME = 'products';
const FIRESTORE_PAGE_LIMIT = 100;

const LEGACY_DEMO_PRODUCT_IDS = new Set([
  'prod-1',
  'prod-2',
  'prod-3',
  'prod-4',
  'prod-5',
  'prod-6',
]);
const LEGACY_DEMO_STORE_IDS = new Set(['store-1', 'store-2', 'store-3', 'store-4']);

function isLegacyDemoProduct(prod: Partial<Product>): boolean {
  if (prod.id && LEGACY_DEMO_PRODUCT_IDS.has(prod.id)) return true;
  if (prod.storeId && LEGACY_DEMO_STORE_IDS.has(prod.storeId)) return true;
  return false;
}

// Corrected section labels for the 1890 menu. Kept here so rows stored in
// Firestore with the old wording render with the corrected names.
const CATEGORY_LABEL_FIXES: Record<string, string> = {
  'بابا': 'بايا',
  'الكالزوني': 'الكاليزوني',
};

function fixCategoryLabel(category: string): string {
  return CATEGORY_LABEL_FIXES[category] ?? category;
}

function fixDescriptionCategory(description: string, oldCategory: string): string {
  const newCategory = CATEGORY_LABEL_FIXES[oldCategory];
  if (!newCategory) return description;
  const suffix = ` - ${oldCategory}`;
  return description.endsWith(suffix)
    ? `${description.slice(0, description.length - suffix.length)} - ${newCategory}`
    : description;
}

function normalizeProductText(prod: Product): Product {
  const normalizedName = prod.name
    ? prod.name
        .replace(/السايحة/g, 'الذائبة')
        .replace(/نعناع فريش/g, 'بالنعناع الطازج')
    : prod.name;
  const rawDesc = prod.description
    ? prod.description
        .replace(/ساندوتشين صاج مقطعين قطع/g, 'ساندوتشان صاج مقطعان')
        .replace(/السايحة/g, 'الذائبة')
        .replace(/عصير مانجو فريش/g, 'عصير مانجو طازج')
    : prod.description;
  const normalizedDesc = rawDesc
    ? fixDescriptionCategory(rawDesc, prod.category || '')
    : rawDesc;

  return {
    ...prod,
    name: normalizedName,
    description: normalizedDesc,
    category: prod.category ? fixCategoryLabel(prod.category) : prod.category,
    image: '',
  };
}

export function getInstantProductsByStore(storeId: string): Product[] {
  return INITIAL_PRODUCTS.filter((p) => p.storeId === storeId).map(normalizeProductText);
}

export async function getProductsByStore(storeId: string): Promise<Product[]> {
  if (LEGACY_DEMO_STORE_IDS.has(storeId)) return [];
  const seededForStore = getInstantProductsByStore(storeId);
  try {
    const canAdminWrite = await isCurrentUserAdmin();
    const products: Product[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
    const maxPages = 6;

    for (let page = 0; page < maxPages; page++) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, COLLECTION_NAME),
            where('storeId', '==', storeId),
            startAfter(lastDoc),
            limit(FIRESTORE_PAGE_LIMIT)
          )
        : query(
            collection(db, COLLECTION_NAME),
            where('storeId', '==', storeId),
            limit(FIRESTORE_PAGE_LIMIT)
          );

      const snap: QuerySnapshot<DocumentData> = await Promise.race([
        getDocs(q),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Firestore products fetch timeout')), 5000)
        ),
      ]);

      snap.forEach((d) => {
        const candidate = normalizeProductText({ id: d.id, ...d.data() } as Product);
        if (isLegacyDemoProduct(candidate)) {
          if (canAdminWrite) {
            deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
          }
          return;
        }
        products.push(candidate);
      });

      if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
        break;
      }
      lastDoc = snap.docs[snap.docs.length - 1] ?? null;
      if (!lastDoc) break;
    }

    const existingIds = new Set(products.map((p) => p.id));
    for (const initProd of seededForStore) {
      if (!existingIds.has(initProd.id)) {
        products.push(initProd);
        if (canAdminWrite) {
          setDoc(doc(db, COLLECTION_NAME, initProd.id), stripUndefinedDeep(initProd), {
            merge: true,
          }).catch(() => {});
        }
      }
    }

    return products.length > 0 ? products : seededForStore;
  } catch {
    return seededForStore;
  }
}

export async function getAllProducts(): Promise<Product[]> {
  try {
    const canAdminWrite = await isCurrentUserAdmin();
    const products: Product[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
    const maxPages = 25;

    for (let page = 0; page < maxPages; page++) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, COLLECTION_NAME),
            startAfter(lastDoc),
            limit(FIRESTORE_PAGE_LIMIT)
          )
        : query(collection(db, COLLECTION_NAME), limit(FIRESTORE_PAGE_LIMIT));

      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      snap.forEach((d) => {
        const candidate = normalizeProductText({ id: d.id, ...d.data() } as Product);
        if (isLegacyDemoProduct(candidate)) {
          if (canAdminWrite) {
            deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
          }
          return;
        }
        products.push(candidate);
      });

      if (snap.docs.length < FIRESTORE_PAGE_LIMIT) {
        break;
      }
      lastDoc = snap.docs[snap.docs.length - 1] ?? null;
      if (!lastDoc) break;
    }

    if (products.length === 0) return INITIAL_PRODUCTS;

    const existingIds = new Set(products.map((p) => p.id));
    for (const initProd of INITIAL_PRODUCTS) {
      if (!existingIds.has(initProd.id)) {
        products.push(initProd);
      }
    }
    return products;
  } catch {
    return INITIAL_PRODUCTS;
  }
}

export async function addProduct(product: Omit<Product, 'id'>): Promise<Product> {
  const newId = `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const fullProduct: Product = stripUndefinedDeep({
    ...product,
    id: newId,
    image: '',
    createdAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, COLLECTION_NAME, newId), fullProduct);
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, `${COLLECTION_NAME}/${newId}`);
  }
  return fullProduct;
}

export async function updateProduct(productId: string, data: Partial<Product>): Promise<void> {
  try {
    const firestorePayload: { [x: string]: ReturnType<typeof deleteField> | Partial<unknown> | undefined } =
      stripUndefinedDeep({ ...data });
    if ('originalPrice' in data && data.originalPrice === undefined) {
      firestorePayload.originalPrice = deleteField();
    }
    await updateDoc(doc(db, COLLECTION_NAME, productId), firestorePayload);
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${productId}`);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, productId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${productId}`);
  }
}

export async function deleteProductsByStore(storeId: string): Promise<number> {
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('storeId', '==', storeId),
      limit(50)
    );
    const snap = await getDocs(q);
    let count = 0;
    for (const docSnap of snap.docs) {
      await deleteDoc(doc(db, COLLECTION_NAME, docSnap.id));
      count++;
    }
    return count;
  } catch {
    return 0;
  }
}
