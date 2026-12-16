import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
} from 'react';
import { Discount } from '../types';
import {
  DiscountsLoadState,
  getDiscountsLoadState,
  getInstantDiscounts,
  subscribeDiscounts,
} from '../services/discountService';
import {
  getActiveDiscounts,
  resolveProductDiscount,
  resolveActiveStoreWideDiscount,
  resolveStoreDiscountSummary,
  ResolvedProductDiscount,
  StoreDiscountSummary,
} from '../../shared/discounts';
import { Product } from '../types';

interface DiscountContextType {
  discounts: Discount[];
  activeDiscounts: Discount[];
  nowMs: number;
  loading: boolean;
  /**
   * Whether the list above came from a real read of the discounts collection, and the
   * reason it could not be read if it did not. Without this the UI cannot tell
   * "this store has no offers" from "we could not load the offers at all".
   */
  discountsLoadState: DiscountsLoadState;
  getProductPricing: (product: Product) => ResolvedProductDiscount;
  getStoreWideDiscount: (storeId: string) => Discount | null;
  getStoreDiscountSummary: (storeId: string) => StoreDiscountSummary;
}

const fallbackPricing = (product: Product): ResolvedProductDiscount =>
  resolveProductDiscount(product, []);

const emptyStoreDiscountSummary: StoreDiscountSummary = {
  hasDiscount: false,
  maxPercent: 0,
  storeWideDiscount: null,
  productDiscountsCount: 0,
  badgeLabel: null,
};

const DiscountContext = createContext<DiscountContextType>({
  discounts: [],
  activeDiscounts: [],
  nowMs: Date.now(),
  loading: false,
  discountsLoadState: { hasLoadedFromRemote: false, error: null, usingSeededFallback: false },
  getProductPricing: fallbackPricing,
  getStoreWideDiscount: () => null,
  getStoreDiscountSummary: () => emptyStoreDiscountSummary,
});

export const DiscountProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [discounts, setDiscounts] = useState<Discount[]>(() => getInstantDiscounts());
  const [loading, setLoading] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [discountsLoadState, setDiscountsLoadState] = useState<DiscountsLoadState>(() =>
    getDiscountsLoadState()
  );

  useEffect(() => {
    const unsub = subscribeDiscounts(
      (list) => {
        setDiscounts(list);
        setNowMs(Date.now());
        setLoading(false);
      },
      setDiscountsLoadState
    );
    return () => unsub();
  }, []);

  // Refresh clock every 30s (and immediately at the next scheduled start/end boundary)
  // so scheduled or expiring discounts automatically take effect without page refresh.
  useEffect(() => {
    const currentNow = Date.now();
    let nextTransitionMs: number | null = null;

    for (const d of discounts) {
      if (!d.isActive) continue;
      if (d.startsAt) {
        const s = Date.parse(d.startsAt);
        if (Number.isFinite(s) && s > currentNow) {
          nextTransitionMs = nextTransitionMs === null ? s : Math.min(nextTransitionMs, s);
        }
      }
      if (d.endsAt) {
        const e = Date.parse(d.endsAt);
        if (Number.isFinite(e) && e > currentNow) {
          nextTransitionMs = nextTransitionMs === null ? e : Math.min(nextTransitionMs, e);
        }
      }
    }

    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);

    let boundaryTimer: ReturnType<typeof setTimeout> | null = null;
    if (nextTransitionMs !== null) {
      const delay = Math.min(Math.max(250, nextTransitionMs - currentNow + 150), 2_147_483_647);
      boundaryTimer = setTimeout(() => {
        setNowMs(Date.now());
      }, delay);
    }

    return () => {
      clearInterval(interval);
      if (boundaryTimer) clearTimeout(boundaryTimer);
    };
  }, [discounts, nowMs]);

  const activeDiscounts = useMemo(
    () => getActiveDiscounts(discounts, nowMs),
    [discounts, nowMs]
  );

  const getProductPricing = useCallback(
    (product: Product): ResolvedProductDiscount =>
      resolveProductDiscount(product, discounts, nowMs),
    [discounts, nowMs]
  );

  const getStoreWideDiscount = useCallback(
    (storeId: string): Discount | null =>
      resolveActiveStoreWideDiscount(storeId, discounts, nowMs),
    [discounts, nowMs]
  );

  const getStoreDiscountSummary = useCallback(
    (storeId: string): StoreDiscountSummary =>
      resolveStoreDiscountSummary(storeId, discounts, nowMs),
    [discounts, nowMs]
  );

  const value = useMemo(
    () => ({
      discounts,
      activeDiscounts,
      nowMs,
      loading,
      discountsLoadState,
      getProductPricing,
      getStoreWideDiscount,
      getStoreDiscountSummary,
    }),
    [
      discounts,
      activeDiscounts,
      nowMs,
      loading,
      discountsLoadState,
      getProductPricing,
      getStoreWideDiscount,
      getStoreDiscountSummary,
    ]
  );

  return <DiscountContext.Provider value={value}>{children}</DiscountContext.Provider>;
};

export const useDiscounts = () => useContext(DiscountContext);
