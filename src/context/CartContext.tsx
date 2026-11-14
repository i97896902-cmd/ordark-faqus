import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { Product, CartItem, Store, Offer, PlatformSettings } from '../types';
import { validateCoupon, getOffers, getInstantOffers } from '../services/offerService';
import {
  getPlatformSettings,
  PLATFORM_SETTINGS_UPDATED_EVENT,
} from '../services/adminService';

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

  const [appliedCoupon, setAppliedCoupon] = useState<Offer | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [availableOffers, setAvailableOffers] = useState<Offer[]>(() => getInstantOffers());
  const [multiStoreNotification, setMultiStoreNotification] = useState<string | null>(null);
  const [deliveryBaseFee, setDeliveryBaseFee] = useState<number | undefined>();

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
    return () => window.removeEventListener(PLATFORM_SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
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
      name: isMultiStore ? `${first.name} + ${storesInCart.length - 1} متجر آخر` : first.name,
      deliveryFee: first.deliveryFee,
      minOrder: first.minOrder,
      logo: first.logo,
    };
  }, [storesInCart, isMultiStore]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    if (items.length === 0) {
      setAppliedCoupon(null);
    }
  }, [items]);

  // Refresh offers lazily in background
  useEffect(() => {
    const timer = setTimeout(() => {
      setAvailableOffers(getInstantOffers());
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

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
    const optionsCost = selectedOptions.reduce((acc, opt) => acc + (Number(opt.price) || 0), 0);
    const unitPrice = Math.max(0, (Number(product.price) || 0) + optionsCost);
    const totalPrice = unitPrice * safeQty;

    // Generate unique ID based on options and store
    const optionsHash = selectedOptions.map((o) => `${o.groupName}:${o.itemName}`).sort().join('|');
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
    setItems((prev) => prev.filter((item) => (item.store?.id || item.product.storeId) !== storeId));
  };

  const clearCart = () => {
    setItems([]);
    setAppliedCoupon(null);
    localStorage.removeItem(CART_STORAGE_KEY);
    localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
  };

  const subtotal = items.reduce((acc, item) => acc + item.totalPrice, 0);

  // Multi-store delivery fee calculation:
  // - 0 stores: 0 EGP
  // - 1 store: that store's delivery fee
  // - Multiple stores: Base highest delivery fee + 10 EGP per additional store!
  const deliveryFee = useMemo(() => {
    if (storesInCart.length === 0) return 0;
    if (storesInCart.length === 1) return deliveryBaseFee ?? storesInCart[0]?.deliveryFee ?? 0;

    const maxBaseFee = deliveryBaseFee ?? Math.max(...storesInCart.map((s) => s.deliveryFee));
    const extraStoresCount = storesInCart.length - 1;
    return maxBaseFee + extraStoresCount * 10;
  }, [storesInCart, deliveryBaseFee]);

  // Calculate discount if coupon applied
  let discountAmount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrder) {
    if (appliedCoupon.discountPercent === 100) {
      discountAmount = deliveryFee; // covers delivery
    } else {
      discountAmount = (subtotal * appliedCoupon.discountPercent) / 100;
      if (appliedCoupon.maxDiscount && discountAmount > appliedCoupon.maxDiscount) {
        discountAmount = appliedCoupon.maxDiscount;
      }
    }
    discountAmount = Math.round(discountAmount);
  }

  const total = Math.max(0, subtotal + deliveryFee - discountAmount);
  const totalItemsCount = items.reduce((acc, item) => acc + item.quantity, 0);

  const applyPromoCode = async (code: string): Promise<boolean> => {
    setCouponError(null);
    setCouponSuccess(null);

    const offers = availableOffers.length > 0 ? availableOffers : await getOffers();
    const res = validateCoupon(code, subtotal, offers);

    if (res.valid && res.offer) {
      setAppliedCoupon(res.offer);
      setCouponSuccess(res.message);
      return true;
    } else {
      setCouponError(res.message);
      return false;
    }
  };

  const removePromoCode = () => {
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponSuccess(null);
  };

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
        discountAmount,
        discount: discountAmount,
        total,
        totalItemsCount,
        appliedCoupon,
        couponCode: appliedCoupon?.code || null,
        couponError,
        couponSuccess,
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
