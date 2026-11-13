import {
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  limit,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Store, StoreStatus } from '../types';
import { INITIAL_STORES } from '../data/initialData';

const COLLECTION_NAME = 'stores';

function normalizeStoreText(store: Store): Store {
  return {
    ...store,
    address: store.address
      ? store.address
          .replace('ب كافيه 9A', 'بجوار كافيه 9A')
          .replace('فاقوس / ', 'فاقوس - ')
      : store.address,
  };
}

let memoryStores: Store[] = INITIAL_STORES.map(normalizeStoreText);

export function getInstantStores(): Store[] {
  return memoryStores;
}

export function saveLocalStores(stores: Store[]): void {
  memoryStores = stores.map(normalizeStoreText);
}

export async function getStores(): Promise<Store[]> {
  try {
    const snap = await Promise.race([
      getDocs(query(collection(db, COLLECTION_NAME), limit(50))),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore stores fetch timeout')), 3000)
      ),
    ]);
    const stores: Store[] = [];
    snap.forEach((d) => {
      stores.push(normalizeStoreText({ id: d.id, ...d.data() } as Store));
    });

    if (stores.length === 0) {
      return getInstantStores();
    }

    if (stores.length < INITIAL_STORES.length) {
      const existingIds = new Set(stores.map((s) => s.id));
      for (const initStore of INITIAL_STORES) {
        if (!existingIds.has(initStore.id)) {
          stores.push(initStore);
          setDoc(doc(db, COLLECTION_NAME, initStore.id), stripUndefinedDeep(initStore), {
            merge: true,
          }).catch(() => {});
        }
      }
    }

    saveLocalStores(stores);
    return stores;
  } catch {
    return getInstantStores();
  }
}

export async function getStoreById(storeId: string): Promise<Store | null> {
  try {
    const docRef = doc(db, COLLECTION_NAME, storeId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as Store;
    }
    return getInstantStores().find((s) => s.id === storeId) || null;
  } catch {
    return getInstantStores().find((s) => s.id === storeId) || null;
  }
}

export async function updateStore(storeId: string, data: Partial<Store>): Promise<void> {
  const cleanData = stripUndefinedDeep(data);
  const current = getInstantStores().map((s) => (s.id === storeId ? { ...s, ...cleanData } : s));
  saveLocalStores(current);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, storeId), cleanData);
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${storeId}`);
  }
}

export async function createStore(store: Omit<Store, 'id'>): Promise<string> {
  const newId = `store-${Date.now()}`;
  const newStore: Store = stripUndefinedDeep({
    ...store,
    id: newId,
    createdAt: new Date().toISOString(),
  });

  const current = getInstantStores();
  saveLocalStores([newStore, ...current.filter((s) => s.id !== newId)]);

  try {
    await setDoc(doc(db, COLLECTION_NAME, newId), newStore);
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, `${COLLECTION_NAME}/${newId}`);
  }
  return newId;
}

export async function deleteStore(storeId: string): Promise<void> {
  const current = getInstantStores().filter((s) => s.id !== storeId);
  saveLocalStores(current);

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, storeId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${storeId}`);
  }
}

export async function setStoreStatus(storeId: string, status: StoreStatus): Promise<void> {
  const current = getInstantStores().map((s) => (s.id === storeId ? { ...s, status } : s));
  saveLocalStores(current);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, storeId), { status });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${storeId}`);
  }
}
