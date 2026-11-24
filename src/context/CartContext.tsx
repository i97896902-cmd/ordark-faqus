import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';
import { Product, CartItem, Store, Offer, PlatformSettings, Order } from '../types';
import {
  getPlatformSettings,
  PLATFORM_SETTINGS_UPDATED_EVENT,
} from '../services/adminService';
import {
  FIRST_ORDER_FREE_DELIVERY_THRESHOLD,
  FIRST_ORDER_STATUS_UPDATED_EVENT,
  ORDER_UPDATED_EVENT,
  hasUserUsedFirstOrderFreeDelivery,
  subscribeCustomerOrders,
} from '../services/orderService';
import {
  FAQOUS_DELIVERY_PROMO,
  isFaqousDeliveryPromoActive,
} from '../../shared';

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
  baseDeliveryFee: number;
  deliveryFee: number;
  isTenEgpDeliveryPromoActive: boolean;
  isEligibleForFirstOrderFreeDelivery: boolean;
  isFirstOrderFreeDeliveryApplied: boolean;
  amountNeededForFreeDelivery: number;
  discountAmount: number;
  discount: number;
  total: number;
  totalItemsCount: number;
  appliedCoupon: Offer | null;
  couponCode: string | null;
  couponError: string | null;
  couponSuccess: string | null;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
  addToCart: (payload: AddToCartPayload) => boolean;
  updateQuantity: (cartItemId: string, newQuantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  removeStoreFromCart: (storeId: string) => void;
  clearCart: () => void;
  applyPromoCode: (code: string) => Promise<boolean>;
  removePromoCode: () => void;
  multiStoreNotification: string | null;
  clearMultiStoreNotification: () => void;
  pendingStoreSwitch: null;
  confirmStoreSwitch: () => void;
  cancelStoreSwitch: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CART_STORAGE_KEY = 'orderak_cart_items';
const LEGACY_CART_STORAGE_KEY = 'lumere_cart_items';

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
  const [deliveryBaseFee, setDeliveryBaseFee] = useState<number | undefined>();

  const [currentUid, setCurrentUid] = useState<string | null>(
    () => auth.currentUser?.uid || null
  );
  const [currentPhone, setCurrentPhone] = useState<string | null>(
    () => auth.currentUser?.phoneNumber || null
  );
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [firstOrderCheckTick, setFirstOrderCheckTick] = useState(0);
  const [isPromoWindowActive, setIsPromoWindowActive] = useState<boolean>(() =>
    isFaqousDeliveryPromoActive()
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIsPromoWindowActive(isFaqousDeliveryPromoActive());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUid(user?.uid || null);
      setCurrentPhone(user?.phoneNumber || null);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    const uid = currentUid || 'guest';
    const unsubOrders = subscribeCustomerOrders(
      uid,
      (ordersList) => {
        setCustomerOrders(ordersList);
      },
      currentPhone || undefined
    );

    const bumpCheck = () => setFirstOrderCheckTick((t) => t + 1);
    window.addEventListener(ORDER_UPDATED_EVENT, bumpCheck);
    window.addEventListener(FIRST_ORDER_STATUS_UPDATED_EVENT, bumpCheck);

    return () => {
      unsubOrders?.();
      window.removeEventListener(ORDER_UPDATED_EVENT, bumpCheck);
      window.removeEventListener(FIRST_ORDER_STATUS_UPDATED_EVENT, bumpCheck);
    };
  }, [currentUid, currentPhone]);

  useEffect(() => {
    const applySettings = (settings: PlatformSettings) => {
      const fee = Number(settings.deliveryBaseFee);
      setDeliveryBaseFee(
        settings.deliveryBaseFee !== undefined &&
          settings.deliveryBaseFee !== null &&
          Number.isFinite(fee) &&
          fee >= 0
          ? fee
          : undefined
      );
    };

    getPlatformSettings().then(applySettings).catch(() => {});
    const handleSettingsUpdate = (event: Event) => {
      applySettings((event as CustomEvent<PlatformSettings>).detail);
    };
    window.addEventListener(PLATFORM_SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
    return () =>
      window.removeEventListener(PLATFORM_SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
  }, []);

  // Group items by store to get distinct stores in cart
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

  // Primary store for backwards compatibility with single-store components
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
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addToCart = (payload: AddToCartPayload): boolean => {
    const { product, store, selectedOptions = [], customerNotes } = payload;
    const safeQty = Math.max(1, Math.min(50, Math.floor(Number(payload.quantity) || 1)));

    // Check if adding from a second or new store
    const isAddingFromNewStore =
      items.length > 0 &&
      !items.some((it) => (it.store?.id || it.product.storeId) === store.id);

    if (isAddingFromNewStore) {
      setMultiStoreNotification(
        `تمت إضافة "${product.name}" من [${store.name}] إلى سلتك المجمعة! 🛍️🛵`
      );
      setTimeout(() => setMultiStoreNotification(null), 4000);
    }

    // Calculate options total
    const optionsCost = selectedOptions.reduce(
      (acc, opt) => acc + (Number(opt.price) || 0),
      0
    );
    const unitPrice = Math.max(0, (Number(product.price) || 0) + optionsCost);
    const totalPrice = unitPrice * safeQty;

    // Generate unique ID based on options and store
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
  };

  const updateQuantity = (cartItemId: string, newQuantity: number) => {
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
  };

  const removeFromCart = (cartItemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== cartItemId));
  };

  const removeStoreFromCart = (storeId: string) => {
    setItems((prev) =>
      prev.filter((item) => (item.store?.id || item.product.storeId) !== storeId)
    );
  };

  const clearCart = () => {
    setItems([]);
    localStorage.removeItem(CART_STORAGE_KEY);
    localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
  };

  const subtotal = items.reduce((acc, item) => acc + item.totalPrice, 0);

  // Base delivery fee before first-order free delivery check
  const baseDeliveryFee = useMemo(() => {
    if (storesInCart.length === 0) return 0;
    if (storesInCart.length === 1) {
      return deliveryBaseFee ?? storesInCart[0]?.deliveryFee ?? 0;
    }

    const maxBaseFee =
      deliveryBaseFee ?? Math.max(...storesInCart.map((s) => s.deliveryFee));
    const extraStoresCount = storesInCart.length - 1;
    return maxBaseFee + extraStoresCount * 10;
  }, [storesInCart, deliveryBaseFee]);

  const isTenEgpDeliveryPromoActive =
    isPromoWindowActive && deliveryBaseFee === undefined;

  const isEligibleForFirstOrderFreeDelivery = useMemo(() => {
    // Re-evaluate whenever auth, customerOrders, or firstOrderCheckTick changes
    void firstOrderCheckTick;
    return !hasUserUsedFirstOrderFreeDelivery(currentUid, currentPhone, customerOrders);
  }, [currentUid, currentPhone, customerOrders, firstOrderCheckTick]);

  const isFirstOrderFreeDeliveryApplied =
    !isTenEgpDeliveryPromoActive &&
    items.length > 0 &&
    isEligibleForFirstOrderFreeDelivery &&
    subtotal > 0 &&
    subtotal >= FIRST_ORDER_FREE_DELIVERY_THRESHOLD;

  const amountNeededForFreeDelivery =
    !isTenEgpDeliveryPromoActive && isEligibleForFirstOrderFreeDelivery
      ? Math.max(0, FIRST_ORDER_FREE_DELIVERY_THRESHOLD - subtotal)
      : 0;

  const deliveryFee =
    items.length === 0
      ? 0
      : isTenEgpDeliveryPromoActive
      ? FAQOUS_DELIVERY_PROMO.feeEgp
      : isFirstOrderFreeDeliveryApplied
      ? 0
      : baseDeliveryFee;

  const discountAmount = 0;
  const total = Math.max(0, subtotal + deliveryFee);
  const totalItemsCount = items.reduce((acc, item) => acc + item.quantity, 0);

  const applyPromoCode = async (): Promise<boolean> => {
    return false;
  };

  const removePromoCode = () => {};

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
        baseDeliveryFee,
        deliveryFee,
        isTenEgpDeliveryPromoActive,
        isEligibleForFirstOrderFreeDelivery,
        isFirstOrderFreeDeliveryApplied,
        amountNeededForFreeDelivery,
        discountAmount,
        discount: discountAmount,
        total,
        totalItemsCount,
        appliedCoupon: null,
        couponCode: null,
        couponError: null,
        couponSuccess: null,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        addToCart,
        updateQuantity,
        removeFromCart,
        removeStoreFromCart,
        clearCart,
        applyPromoCode,
        removePromoCode,
        multiStoreNotification,
        clearMultiStoreNotification: () => setMultiStoreNotification(null),
        pendingStoreSwitch: null,
        confirmStoreSwitch: () => {},
        cancelStoreSwitch: () => {},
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
