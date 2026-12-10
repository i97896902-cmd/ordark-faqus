import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { Product, CartItem, Store } from '../types';
import { STORAGE_KEYS } from '../../shared';

export interface AddToCartPayload {
  product: Product;
  store: Store;
  quantity: number;
  selectedOptions?: {
    groupName: string;
    itemName: string;
    price: number;
  }[];
  customerNotes?: string;
}

export interface CartStoreSummary {
  id: string;
  name: string;
  deliveryFee: number;
  minOrder: number;
  logo?: string;
  itemsCount: number;
  subtotal: number;
}

interface CartContextType {
  items: CartItem[];
  currentStore: {
    id: string;
    name: string;
    deliveryFee: number;
    minOrder: number;
    ownerId?: string;
    logo?: string;
  } | null;
  storeId: string;
  storeName: string;
  storesInCart: CartStoreSummary[];
  isMultiStore: boolean;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  totalItemsCount: number;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
  addToCart: (payload: AddToCartPayload) => boolean;
  updateQuantity: (cartItemId: string, newQuantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  removeStoreFromCart: (storeId: string) => void;
  clearCart: () => void;
  multiStoreNotification: string | null;
  clearMultiStoreNotification: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CART_STORAGE_KEY = STORAGE_KEYS.CART_ITEMS;
const LEGACY_CART_STORAGE_KEY = STORAGE_KEYS.LEGACY_CART_ITEMS;

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const currentSaved = localStorage.getItem(CART_STORAGE_KEY);
      if (currentSaved) {
        return JSON.parse(currentSaved);
      }
      // One-time migration from legacy key
      const legacySaved = localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      if (legacySaved) {
        const parsed = JSON.parse(legacySaved);
        localStorage.setItem(CART_STORAGE_KEY, legacySaved);
        localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
        return Array.isArray(parsed) ? parsed : [];
      }
      return [];
    } catch {
      return [];
    }
  });

  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [multiStoreNotification, setMultiStoreNotification] = useState<string | null>(null);
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
    };
  }, []);

  const storesInCart: CartStoreSummary[] = useMemo(() => {
    const storeMap = new Map<string, CartStoreSummary>();

    items.forEach((item) => {
      const storeId = item.store?.id || item.product.storeId || 'default-store';
      const storeName = item.store?.name || 'متجر أوردرك';
      const deliveryFee = item.store?.deliveryFee ?? 15;
      const minOrder = item.store?.minOrder ?? 30;
      const logo = item.store?.logo;

      const existing = storeMap.get(storeId);
      if (existing) {
        existing.itemsCount += item.quantity;
        existing.subtotal += item.totalPrice;
      } else {
        storeMap.set(storeId, {
          id: storeId,
          name: storeName,
          deliveryFee,
          minOrder,
          logo,
          itemsCount: item.quantity,
          subtotal: item.totalPrice,
        });
      }
    });

    return Array.from(storeMap.values());
  }, [items]);

  const isMultiStore = storesInCart.length > 1;

  const currentStore = useMemo(() => {
    const first = storesInCart[0];
    if (!first) return null;
    return {
      id: first.id,
      name: isMultiStore
        ? `${first.name} + ${storesInCart.length - 1} متجر آخر`
        : first.name,
      deliveryFee: first.deliveryFee,
      minOrder: first.minOrder,
      logo: first.logo,
    };
  }, [storesInCart, isMultiStore]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  const clearMultiStoreNotification = useCallback(() => {
    if (notificationTimerRef.current) {
      clearTimeout(notificationTimerRef.current);
      notificationTimerRef.current = null;
    }
    setMultiStoreNotification(null);
  }, []);

  const addToCart = useCallback(
    (payload: AddToCartPayload): boolean => {
      const { product, store, selectedOptions = [], customerNotes } = payload;
      const safeQty = Math.max(1, Math.min(50, Math.floor(Number(payload.quantity) || 1)));

      const isAddingFromNewStore =
        items.length > 0 &&
        !items.some((it) => (it.store?.id || it.product.storeId) === store.id);

      if (isAddingFromNewStore) {
        setMultiStoreNotification(
          `تمت إضافة "${product.name}" من [${store.name}] إلى سلتك المجمعة! 🛍️🛵`
        );
        if (notificationTimerRef.current) {
          clearTimeout(notificationTimerRef.current);
        }
        notificationTimerRef.current = setTimeout(() => {
          setMultiStoreNotification(null);
          notificationTimerRef.current = null;
        }, 4000);
      }

      const optionsCost = selectedOptions.reduce(
        (acc, opt) => acc + (Number(opt.price) || 0),
        0
      );
      const unitPrice = Math.max(0, (Number(product.price) || 0) + optionsCost);
      const totalPrice = unitPrice * safeQty;

      const optionsHash = selectedOptions
        .map((o) => `${o.groupName}:${o.itemName}`)
        .sort()
        .join('|');
      const cartItemId = `${store.id}_${product.id}_${optionsHash}`;

      setItems((prev) => {
        const existingIdx = prev.findIndex((item) => item.id === cartItemId);
        const existingItem = existingIdx > -1 ? prev[existingIdx] : undefined;
        if (existingIdx > -1 && existingItem) {
          const copy = [...prev];
          const newQty = Math.min(50, existingItem.quantity + safeQty);
          copy[existingIdx] = {
            ...existingItem,
            quantity: newQty,
            totalPrice: newQty * unitPrice,
            customerNotes: customerNotes || existingItem.customerNotes,
          };
          return copy;
        }
        return [
          ...prev,
          {
            id: cartItemId,
            product,
            store: {
              id: store.id,
              name: store.name,
              deliveryFee: store.deliveryFee ?? 15,
              minOrder: store.minOrder ?? 30,
              logo: store.logo,
            },
            quantity: safeQty,
            selectedOptions,
            customerNotes,
            unitPrice,
            totalPrice,
          },
        ];
      });

      return true;
    },
    [items]
  );

  const removeFromCart = useCallback((cartItemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== cartItemId));
  }, []);

  const updateQuantity = useCallback(
    (cartItemId: string, newQuantity: number) => {
      const cleanQty = Math.floor(Number(newQuantity) || 0);
      if (cleanQty <= 0) {
        removeFromCart(cartItemId);
        return;
      }
      const clampedQty = Math.min(50, cleanQty);
      setItems((prev) =>
        prev.map((item) =>
          item.id === cartItemId
            ? {
                ...item,
                quantity: clampedQty,
                totalPrice: item.unitPrice * clampedQty,
              }
            : item
        )
      );
    },
    [removeFromCart]
  );

  const removeStoreFromCart = useCallback((storeId: string) => {
    setItems((prev) =>
      prev.filter((item) => (item.store?.id || item.product.storeId) !== storeId)
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const subtotal = useMemo(
    () => items.reduce((acc, item) => acc + item.totalPrice, 0),
    [items]
  );
  const totalItemsCount = useMemo(
    () => items.reduce((acc, item) => acc + item.quantity, 0),
    [items]
  );

  // Delivery fee is intentionally hidden & unset before order confirmation; Admin sets it afterward.
  const deliveryFee = 0;
  const discount = 0;
  const total = Math.max(0, subtotal);

  return (
    <CartContext.Provider
      value={{
        items,
        currentStore,
        storeId: currentStore?.id || 'default-store',
        storeName: currentStore?.name || 'متجر أوردرك',
        storesInCart,
        isMultiStore,
        subtotal,
        deliveryFee,
        discount,
        total,
        totalItemsCount,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        addToCart,
        updateQuantity,
        removeFromCart,
        removeStoreFromCart,
        clearCart,
        multiStoreNotification,
        clearMultiStoreNotification,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
