import {
  collection,
  query,
  where,
  limit,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Product } from '../types';
import { INITIAL_PRODUCTS } from '../data/initialData';

const COLLECTION_NAME = 'products';

function normalizeProductText(prod: Product): Product {
  return {
    ...prod,
    name: prod.name
      ? prod.name
          .replace(/تومية/g, 'ثومية')
          .replace(/السايحة/g, 'الذائبة')
          .replace(/نعناع فريش/g, 'بالنعناع الطازج')
      : prod.name,
    description: prod.description
      ? prod.description
          .replace(/تومية/g, 'ثومية')
          .replace(/التومية/g, 'الثومية')
          .replace(/ساندوتشين صاج مقطعين قطع/g, 'ساندوتشان صاج مقطعان')
          .replace(/السايحة/g, 'الذائبة')
          .replace(/خبز فرنساوي/g, 'خبز فرنسي')
          .replace(/عصير مانجو فريش/g, 'عصير مانجو طازج')
      : prod.description,
  };
}

export function getInstantProductsByStore(storeId: string): Product[] {
  return INITIAL_PRODUCTS.filter((p) => p.storeId === storeId).map(normalizeProductText);
}

export async function getProductsByStore(storeId: string): Promise<Product[]> {
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('storeId', '==', storeId),
      limit(50)
    );
    const snap = await Promise.race([
      getDocs(q),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore products fetch timeout')), 3000)
      ),
    ]);
    const products: Product[] = [];
    snap.forEach((d) => {
      products.push(normalizeProductText({ id: d.id, ...d.data() } as Product));
    });
    return products.length > 0 ? products : getInstantProductsByStore(storeId);
  } catch {
    return getInstantProductsByStore(storeId);
  }
}

export async function getAllProducts(): Promise<Product[]> {
  try {
    const snap = await getDocs(query(collection(db, COLLECTION_NAME), limit(50)));
    const products: Product[] = [];
    snap.forEach((d) => {
      products.push({ id: d.id, ...d.data() } as Product);
    });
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
