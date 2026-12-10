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
import { db, isCurrentUserAdmin } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Store, StoreStatus } from '../types';
import { INITIAL_STORES } from '../data/initialData';

const COLLECTION_NAME = 'stores';

const LEGACY_DEMO_STORE_IDS = new Set(['store-1', 'store-2', 'store-3', 'store-4']);
const LEGACY_DEMO_STORE_NAMES = new Set([
  'مشويات الشرقاوي فاقوس',
  'شاورما وبيتزا السلطان',
  'ماركت خير بلدنا فاقوس',
  'حلواني ومخبوزات قصر الشام',
]);

function isLegacyDemoStore(store: Partial<Store>): boolean {
  if (store.id && LEGACY_DEMO_STORE_IDS.has(store.id)) return true;
  if (store.name && LEGACY_DEMO_STORE_NAMES.has(store.name.trim())) return true;
  if (store.arabicName && LEGACY_DEMO_STORE_NAMES.has(store.arabicName.trim())) return true;
  return false;
}

const SEEDED_STORE_MAP = new Map<string, Store>(INITIAL_STORES.map((s) => [s.id, s]));

function normalizeStoreText(store: Store): Store {
  const seeded = SEEDED_STORE_MAP.get(store.id);
  const hasCustomLogo =
    Boolean(store.logo) && (store.logo.startsWith('http') || store.logo.startsWith('data:'));
  const hasCustomCover =
    Boolean(store.coverImage) &&
    (store.coverImage.startsWith('http') || store.coverImage.startsWith('data:'));
  const logo = seeded && !hasCustomLogo ? seeded.logo : store.logo;
  const coverImage = seeded && !hasCustomCover ? seeded.coverImage : store.coverImage;

  return {
    ...store,
    logo,
    coverImage,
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
  memoryStores = stores.filter((s) => !isLegacyDemoStore(s)).map(normalizeStoreText);
}

export async function getStores(): Promise<Store[]> {
  try {
    const canAdminWrite = await isCurrentUserAdmin();
    const snap = await Promise.race([
      getDocs(query(collection(db, COLLECTION_NAME), limit(100))),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore stores fetch timeout')), 5000)
      ),
    ]);
    const stores: Store[] = [];
    snap.forEach((d) => {
      const raw = { id: d.id, ...d.data() } as Store;
      if (isLegacyDemoStore(raw)) {
        if (canAdminWrite) {
          deleteDoc(doc(db, COLLECTION_NAME, d.id)).catch(() => {});
        }
        return;
      }
      const candidate = normalizeStoreText(raw);
      if (
        canAdminWrite &&
        (candidate.logo !== raw.logo || candidate.coverImage !== raw.coverImage)
      ) {
        setDoc(
          doc(db, COLLECTION_NAME, d.id),
          { logo: candidate.logo, coverImage: candidate.coverImage },
          { merge: true }
        ).catch(() => {});
      }
      stores.push(candidate);
    });

    const existingIds = new Set(stores.map((s) => s.id));
    for (const initStore of INITIAL_STORES) {
      if (!existingIds.has(initStore.id)) {
        stores.push(initStore);
        if (canAdminWrite) {
          setDoc(doc(db, COLLECTION_NAME, initStore.id), stripUndefinedDeep(initStore), {
            merge: true,
          }).catch(() => {});
        }
      }
    }

    if (stores.length === 0) {
      return getInstantStores();
    }

    saveLocalStores(stores);
    return stores;
  } catch {
    return getInstantStores();
  }
}

export async function getStoreById(storeId: string): Promise<Store | null> {
  if (LEGACY_DEMO_STORE_IDS.has(storeId)) return null;
  try {
    const docRef = doc(db, COLLECTION_NAME, storeId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const store = normalizeStoreText({ id: snap.id, ...snap.data() } as Store);
      if (isLegacyDemoStore(store)) return null;
      return store;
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
