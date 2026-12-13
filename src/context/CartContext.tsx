import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { Product, CartItem, Store, DiscountSummarySnapshot } from '../types';
import {
  STORAGE_KEYS,
  resolveProductDiscount,
  roundCurrencyEgp,
} from '../../shared';
import { useDiscounts } from './DiscountContext';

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
  originalSubtotal: number;
  subtotal: number;
  deliveryFee: number;
  promotionSavings: number;
  discount: number;
  total: number;
  appliedDiscountsSummary: DiscountSummarySnapshot[];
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
  const { discounts, nowMs } = useDiscounts();

  const [rawItems, setRawItems] = useState<CartItem[]>(() => {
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

  // Always compute cart line prices dynamically against active discounts so toggling,
  // editing, starting, or expiring a discount updates the cart immediately.
  const items: CartItem[] = useMemo(() => {
    return rawItems.map((item) => {
      const optionsCost = (item.selectedOptions || []).reduce(
        (acc, opt) => acc + (Number(opt.price) || 0),
        0
      );
      const resolved = resolveProductDiscount(item.product, discounts, nowMs);
      const originalUnitPrice = roundCurrencyEgp(resolved.originalPrice + optionsCost);
      const unitPrice = roundCurrencyEgp(resolved.finalPrice + optionsCost);
      const totalPrice = roundCurrencyEgp(unitPrice * item.quantity);
      const discountSavingsPerUnit = roundCurrencyEgp(
        Math.max(0, originalUnitPrice - unitPrice)
      );

      return {
        ...item,
        originalUnitPrice,
        unitPrice,
        totalPrice,
        discountPercent: resolved.discountPercent > 0 ? resolved.discountPercent : undefined,
        discountSavingsPerUnit:
          discountSavingsPerUnit > 0 ? discountSavingsPerUnit : undefined,
        appliedDiscountId: resolved.appliedDiscount?.id,
        appliedDiscountTitle: resolved.appliedDiscount?.title,
      };
    });
  }, [rawItems, discounts, nowMs]);

  const storesInCart: CartStoreSummary[] = useMemo(() => {
    const storeMap = new Map<string, CartStoreSummary>();

    items.forEach((item) => {
      const storeId = item.store?.id || item.product.storeId || 'default-store';
      const storeName = item.store?.name || 'متجر اوردارك';
      const deliveryFee = item.store?.deliveryFee ?? 15;
      const minOrder = item.store?.minOrder ?? 30;
      const logo = item.store?.logo;

      const existing = storeMap.get(storeId);
      if (existing) {
        existing.itemsCount += item.quantity;
        existing.subtotal = roundCurrencyEgp(existing.subtotal + item.totalPrice);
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
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(rawItems));
    } catch {
      // ignore storage quota errors
    }
  }, [rawItems]);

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
        rawItems.length > 0 &&
        !rawItems.some((it) => (it.store?.id || it.product.storeId) === store.id);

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
      const resolved = resolveProductDiscount(product, discounts, Date.now());
      const originalUnitPrice = roundCurrencyEgp(resolved.originalPrice + optionsCost);
      const unitPrice = roundCurrencyEgp(resolved.finalPrice + optionsCost);
      const totalPrice = roundCurrencyEgp(unitPrice * safeQty);

      const optionsHash = selectedOptions
        .map((o) => `${o.groupName}:${o.itemName}`)
        .sort()
        .join('|');
      const cartItemId = `${store.id}_${product.id}_${optionsHash}`;

      setRawItems((prev) => {
        const existingIdx = prev.findIndex((item) => item.id === cartItemId);
        const existingItem = existingIdx > -1 ? prev[existingIdx] : undefined;
        if (existingIdx > -1 && existingItem) {
          const copy = [...prev];
          const newQty = Math.min(50, existingItem.quantity + safeQty);
          copy[existingIdx] = {
            ...existingItem,
            product,
            quantity: newQty,
            originalUnitPrice,
            unitPrice,
            totalPrice: roundCurrencyEgp(newQty * unitPrice),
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
            originalUnitPrice,
            unitPrice,
            totalPrice,
          },
        ];
      });

      return true;
    },
    [rawItems, discounts]
  );

  const removeFromCart = useCallback((cartItemId: string) => {
    setRawItems((prev) => prev.filter((item) => item.id !== cartItemId));
  }, []);

  const updateQuantity = useCallback(
    (cartItemId: string, newQuantity: number) => {
      const cleanQty = Math.floor(Number(newQuantity) || 0);
      if (cleanQty <= 0) {
        removeFromCart(cartItemId);
        return;
      }
      const clampedQty = Math.min(50, cleanQty);
      setRawItems((prev) =>
        prev.map((item) =>
          item.id === cartItemId
            ? {
                ...item,
                quantity: clampedQty,
                totalPrice: roundCurrencyEgp(item.unitPrice * clampedQty),
              }
            : item
        )
      );
    },
    [removeFromCart]
  );

  const removeStoreFromCart = useCallback((storeId: string) => {
    setRawItems((prev) =>
      prev.filter((item) => (item.store?.id || item.product.storeId) !== storeId)
    );
  }, []);

  const clearCart = useCallback(() => {
    setRawItems([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const originalSubtotal = useMemo(
    () =>
      roundCurrencyEgp(
        items.reduce(
          (acc, item) => acc + (item.originalUnitPrice ?? item.unitPrice) * item.quantity,
          0
        )
      ),
    [items]
  );

  const subtotal = useMemo(
    () => roundCurrencyEgp(items.reduce((acc, item) => acc + item.totalPrice, 0)),
    [items]
  );

  const promotionSavings = useMemo(
    () => roundCurrencyEgp(Math.max(0, originalSubtotal - subtotal)),
    [originalSubtotal, subtotal]
  );

  const appliedDiscountsSummary: DiscountSummarySnapshot[] = useMemo(() => {
    const map = new Map<string, DiscountSummarySnapshot>();
    for (const item of items) {
      if (!item.appliedDiscountId || !item.discountSavingsPerUnit) continue;
      const lineSavings = roundCurrencyEgp(item.discountSavingsPerUnit * item.quantity);
      if (lineSavings <= 0) continue;
      const rule = discounts.find((d) => d.id === item.appliedDiscountId);
      const existing = map.get(item.appliedDiscountId);
      if (existing) {
        existing.savingsAmount = roundCurrencyEgp(existing.savingsAmount + lineSavings);
      } else {
        map.set(item.appliedDiscountId, {
          discountId: item.appliedDiscountId,
          title: item.appliedDiscountTitle || rule?.title || 'خصم',
          scope: rule?.scope || 'product',
          percentage: item.discountPercent || rule?.percentage || 0,
          savingsAmount: lineSavings,
        });
      }
    }
    return Array.from(map.values());
  }, [items, discounts]);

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
        storeName: currentStore?.name || 'متجر اوردارك',
        storesInCart,
        isMultiStore,
        originalSubtotal,
        subtotal,
        deliveryFee,
        promotionSavings,
        discount,
        total,
        appliedDiscountsSummary,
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
