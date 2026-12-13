export type DiscountScope = 'store' | 'product';

export type DiscountLifecycleStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export interface DiscountRule {
  id: string;
  title: string;
  scope: DiscountScope;
  storeId: string;
  storeName: string;
  productId?: string;
  productName?: string;
  percentage: number; // 1..100
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface DiscountableProductInput {
  id: string;
  storeId: string;
  name?: string;
  price?: number;
  originalPrice?: number;
  isAvailable?: boolean;
}

export interface ResolvedProductDiscount {
  originalPrice: number;
  finalPrice: number;
  discountPercent: number;
  savingsAmount: number;
  hasDiscount: boolean;
  appliedDiscount: DiscountRule | null;
}

export interface DiscountSummarySnapshot {
  discountId: string;
  title: string;
  scope: DiscountScope;
  percentage: number;
  savingsAmount: number;
}

export interface OrderDiscountItemInput {
  productId?: string;
  productName?: string;
  storeId?: string;
  storeName?: string;
  quantity?: number;
  unitPrice?: number;
  originalUnitPrice?: number;
  discountPercent?: number;
  discountAmount?: number;
  appliedDiscountId?: string;
  appliedDiscountTitle?: string;
  product?: {
    id?: string;
    name?: string;
    storeId?: string;
    price?: number;
  };
}

export interface OrderDiscountRecordInput {
  id: string;
  storeId?: string;
  storeName?: string;
  status?: string;
  subtotal?: number;
  originalSubtotal?: number;
  promotionSavings?: number;
  discount?: number;
  items?: OrderDiscountItemInput[];
  appliedDiscountsSummary?: DiscountSummarySnapshot[];
}

export interface PerDiscountPerformance {
  discount: DiscountRule;
  status: DiscountLifecycleStatus;
  affectedProductsCount: number;
  ordersCount: number;
  totalSavingsGranted: number;
}

export interface TopDiscountedProductStat {
  productId: string;
  productName: string;
  storeName: string;
  quantitySold: number;
  ordersCount: number;
  totalSavingsGranted: number;
}

export interface DiscountsAnalyticsSummary {
  totalDiscounts: number;
  activeDiscountsCount: number;
  scheduledDiscountsCount: number;
  expiredDiscountsCount: number;
  inactiveDiscountsCount: number;
  discountedProductsCount: number;
  totalDiscountValueGranted: number;
  topDiscountedProducts: TopDiscountedProductStat[];
  perDiscountStats: PerDiscountPerformance[];
}

/**
 * Rounds EGP currency cleanly to 2 decimal places without binary floating-point drift.
 */
export function roundCurrencyEgp(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round((amount + Number.EPSILON) * 100) / 100);
}

/**
 * Validates and clamps percentage to [0, 100].
 */
export function normalizeDiscountPercentage(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num * 100) / 100));
}

function parseTimestampMs(iso?: string): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Determines the exact lifecycle status of a discount rule at `nowMs`.
 * Precedence:
 * 1. If manually disabled (`isActive === false`): 'inactive'
 * 2. If `endsAt` has passed (`nowMs > endsAtMs`): 'expired'
 * 3. If `startsAt` is in the future (`nowMs < startsAtMs`): 'scheduled'
 * 4. Otherwise: 'active'
 */
export function getDiscountLifecycleStatus(
  discount: Pick<DiscountRule, 'isActive' | 'startsAt' | 'endsAt' | 'percentage'>,
  nowMs = Date.now()
): DiscountLifecycleStatus {
  if (!discount.isActive || normalizeDiscountPercentage(discount.percentage) < 1) {
    return 'inactive';
  }
  const startsMs = parseTimestampMs(discount.startsAt);
  const endsMs = parseTimestampMs(discount.endsAt);

  if (endsMs !== null && nowMs > endsMs) {
    return 'expired';
  }
  if (startsMs !== null && nowMs < startsMs) {
    return 'scheduled';
  }
  return 'active';
}

export function isDiscountActiveAt(
  discount: Pick<DiscountRule, 'isActive' | 'startsAt' | 'endsAt' | 'percentage'>,
  nowMs = Date.now()
): boolean {
  return getDiscountLifecycleStatus(discount, nowMs) === 'active';
}

/**
 * Resolves the single best active discount for a product without ever stacking or doubling.
 *
 * Rules:
 * - Store-wide discounts apply to all active (`isAvailable !== false`) products of that store.
 * - Product-specific discounts apply only to that matching `productId` (and store) when active.
 * - If multiple discounts match (e.g. a 20% store-wide AND a 30% product-specific),
 *   ONLY the highest percentage (`max`) applies — percentages are NEVER summed or chained.
 * - Formula: Final Price = Original Price × (1 - Discount Percentage / 100).
 * - Never mutates `product.price`.
 */
export function resolveProductDiscount(
  product: DiscountableProductInput,
  discounts: ReadonlyArray<DiscountRule> | null | undefined,
  nowMs = Date.now()
): ResolvedProductDiscount {
  const basePrice = Math.max(0, Number(product.price) || 0);
  const staticOriginal =
    typeof product.originalPrice === 'number' && product.originalPrice > basePrice
      ? product.originalPrice
      : null;

  if (!Array.isArray(discounts) || discounts.length === 0 || basePrice <= 0) {
    if (staticOriginal !== null) {
      const pct = normalizeDiscountPercentage(
        ((staticOriginal - basePrice) / staticOriginal) * 100
      );
      return {
        originalPrice: roundCurrencyEgp(staticOriginal),
        finalPrice: roundCurrencyEgp(basePrice),
        discountPercent: pct,
        savingsAmount: roundCurrencyEgp(staticOriginal - basePrice),
        hasDiscount: pct > 0 && staticOriginal > basePrice,
        appliedDiscount: null,
      };
    }
    return {
      originalPrice: roundCurrencyEgp(basePrice),
      finalPrice: roundCurrencyEgp(basePrice),
      discountPercent: 0,
      savingsAmount: 0,
      hasDiscount: false,
      appliedDiscount: null,
    };
  }

  // Unavailable products cannot benefit from active promotions
  if (product.isAvailable === false) {
    return {
      originalPrice: roundCurrencyEgp(basePrice),
      finalPrice: roundCurrencyEgp(basePrice),
      discountPercent: 0,
      savingsAmount: 0,
      hasDiscount: false,
      appliedDiscount: null,
    };
  }

  let bestDiscount: DiscountRule | null = null;
  let bestPercent = 0;
  const prodId = String(product.id || '').trim();
  const prodStoreId = String(product.storeId || '').trim();

  for (const rule of discounts) {
    if (!rule || String(rule.storeId || '').trim() !== prodStoreId) continue;
    if (!isDiscountActiveAt(rule, nowMs)) continue;

    const ruleProdId = String(rule.productId || '').trim();
    const matchesScope =
      rule.scope === 'store' ||
      (rule.scope === 'product' && Boolean(ruleProdId) && ruleProdId === prodId);
    if (!matchesScope) continue;

    const pct = normalizeDiscountPercentage(rule.percentage);
    if (pct < 1) continue;

    if (
      pct > bestPercent ||
      (pct === bestPercent &&
        bestDiscount &&
        rule.scope === 'product' &&
        bestDiscount.scope === 'store')
    ) {
      bestPercent = pct;
      bestDiscount = rule;
    }
  }

  if (!bestDiscount || bestPercent <= 0) {
    if (staticOriginal !== null) {
      const pct = normalizeDiscountPercentage(
        ((staticOriginal - basePrice) / staticOriginal) * 100
      );
      return {
        originalPrice: roundCurrencyEgp(staticOriginal),
        finalPrice: roundCurrencyEgp(basePrice),
        discountPercent: pct,
        savingsAmount: roundCurrencyEgp(staticOriginal - basePrice),
        hasDiscount: pct > 0 && staticOriginal > basePrice,
        appliedDiscount: null,
      };
    }
    return {
      originalPrice: roundCurrencyEgp(basePrice),
      finalPrice: roundCurrencyEgp(basePrice),
      discountPercent: 0,
      savingsAmount: 0,
      hasDiscount: false,
      appliedDiscount: null,
    };
  }

  const finalPrice = roundCurrencyEgp(basePrice * (1 - bestPercent / 100));
  const originalPrice = roundCurrencyEgp(basePrice);
  const savingsAmount = roundCurrencyEgp(originalPrice - finalPrice);

  return {
    originalPrice,
    finalPrice,
    discountPercent: bestPercent,
    savingsAmount,
    hasDiscount: savingsAmount > 0 || bestPercent > 0,
    appliedDiscount: bestDiscount,
  };
}

/**
 * Resolves the highest active store-wide discount for a specific store.
 */
export function resolveActiveStoreWideDiscount(
  storeId: string,
  discounts: ReadonlyArray<DiscountRule> | null | undefined,
  nowMs = Date.now()
): DiscountRule | null {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId || !Array.isArray(discounts)) return null;
  let best: DiscountRule | null = null;
  let bestPct = 0;

  for (const rule of discounts) {
    if (!rule || rule.scope !== 'store' || String(rule.storeId || '').trim() !== cleanStoreId) {
      continue;
    }
    if (!isDiscountActiveAt(rule, nowMs)) continue;
    const pct = normalizeDiscountPercentage(rule.percentage);
    if (pct >= 1 && pct > bestPct) {
      bestPct = pct;
      best = rule;
    }
  }
  return best;
}

export interface StoreDiscountSummary {
  hasDiscount: boolean;
  maxPercent: number;
  storeWideDiscount: DiscountRule | null;
  productDiscountsCount: number;
  badgeLabel: string | null;
}

/**
 * Returns all currently active discounts sorted from highest percentage to lowest.
 */
export function getActiveDiscounts(
  discounts: ReadonlyArray<DiscountRule> | null | undefined,
  nowMs = Date.now()
): DiscountRule[] {
  if (!Array.isArray(discounts) || discounts.length === 0) return [];
  return discounts
    .filter((rule) => Boolean(rule) && isDiscountActiveAt(rule, nowMs))
    .sort((a, b) => normalizeDiscountPercentage(b.percentage) - normalizeDiscountPercentage(a.percentage));
}

/**
 * Computes whether a store has any active promotion (either store-wide or product-specific)
 * along with its display badge label.
 */
export function resolveStoreDiscountSummary(
  storeId: string,
  discounts: ReadonlyArray<DiscountRule> | null | undefined,
  nowMs = Date.now()
): StoreDiscountSummary {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId || !Array.isArray(discounts) || discounts.length === 0) {
    return {
      hasDiscount: false,
      maxPercent: 0,
      storeWideDiscount: null,
      productDiscountsCount: 0,
      badgeLabel: null,
    };
  }

  let storeWideDiscount: DiscountRule | null = null;
  let storeWideMax = 0;
  let productMax = 0;
  let productDiscountsCount = 0;

  for (const rule of discounts) {
    if (!rule || String(rule.storeId || '').trim() !== cleanStoreId) continue;
    if (!isDiscountActiveAt(rule, nowMs)) continue;
    const pct = normalizeDiscountPercentage(rule.percentage);
    if (pct < 1) continue;

    if (rule.scope === 'store') {
      if (pct > storeWideMax) {
        storeWideMax = pct;
        storeWideDiscount = rule;
      }
    } else if (rule.scope === 'product' && rule.productId) {
      productDiscountsCount += 1;
      if (pct > productMax) {
        productMax = pct;
      }
    }
  }

  const maxPercent = Math.max(storeWideMax, productMax);
  if (maxPercent < 1) {
    return {
      hasDiscount: false,
      maxPercent: 0,
      storeWideDiscount: null,
      productDiscountsCount: 0,
      badgeLabel: null,
    };
  }

  const badgeLabel =
    storeWideDiscount && storeWideMax >= productMax
      ? `خصم ${storeWideMax}%`
      : `خصم حتى ${maxPercent}%`;

  return {
    hasDiscount: true,
    maxPercent,
    storeWideDiscount,
    productDiscountsCount,
    badgeLabel,
  };
}

/**
 * Counts how many active catalog products belong to / benefit from a given discount rule.
 */
export function countAffectedProductsForDiscount(
  discount: Pick<DiscountRule, 'scope' | 'storeId' | 'productId'>,
  products: ReadonlyArray<DiscountableProductInput>
): number {
  if (!Array.isArray(products) || products.length === 0) return 0;
  const cleanStoreId = String(discount.storeId || '').trim();
  const cleanProdId = String(discount.productId || '').trim();
  if (discount.scope === 'store') {
    return products.filter(
      (p) => String(p.storeId || '').trim() === cleanStoreId && p.isAvailable !== false
    ).length;
  }
  if (!cleanProdId) return 0;
  return products.some(
    (p) =>
      String(p.id || '').trim() === cleanProdId &&
      String(p.storeId || '').trim() === cleanStoreId &&
      p.isAvailable !== false
  )
    ? 1
    : 0;
}

/**
 * Computes full discount analytics across active/scheduled/expired rules, products, and historical orders.
 */
export function computeDiscountsAnalytics(
  discounts: ReadonlyArray<DiscountRule>,
  products: ReadonlyArray<DiscountableProductInput>,
  orders: ReadonlyArray<OrderDiscountRecordInput>,
  nowMs = Date.now()
): DiscountsAnalyticsSummary {
  let activeDiscountsCount = 0;
  let scheduledDiscountsCount = 0;
  let expiredDiscountsCount = 0;
  let inactiveDiscountsCount = 0;

  for (const rule of discounts) {
    const status = getDiscountLifecycleStatus(rule, nowMs);
    if (status === 'active') activeDiscountsCount += 1;
    else if (status === 'scheduled') scheduledDiscountsCount += 1;
    else if (status === 'expired') expiredDiscountsCount += 1;
    else inactiveDiscountsCount += 1;
  }

  let discountedProductsCount = 0;
  for (const prod of products) {
    if (prod.isAvailable === false) continue;
    const resolved = resolveProductDiscount(prod, discounts, nowMs);
    if (resolved.appliedDiscount && resolved.discountPercent > 0) {
      discountedProductsCount += 1;
    }
  }

  let totalDiscountValueGranted = 0;
  const perDiscountOrdersMap = new Map<string, Set<string>>();
  const perDiscountSavingsMap = new Map<string, number>();
  const topProductsMap = new Map<string, TopDiscountedProductStat>();

  for (const ord of orders) {
    if (ord.status === 'cancelled' || ord.status === 'rejected') continue;

    let orderSavings = 0;
    const items = Array.isArray(ord.items) ? ord.items : [];

    for (const it of items) {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unit = Math.max(0, Number(it.unitPrice) || 0);
      const origUnit =
        typeof it.originalUnitPrice === 'number' && it.originalUnitPrice > unit
          ? it.originalUnitPrice
          : unit;
      const lineSavings =
        typeof it.discountAmount === 'number' && it.discountAmount > 0
          ? roundCurrencyEgp(it.discountAmount)
          : roundCurrencyEgp(Math.max(0, origUnit - unit) * qty);

      if (lineSavings > 0) {
        orderSavings = roundCurrencyEgp(orderSavings + lineSavings);

        const prodId = it.productId || it.product?.id || it.productName || 'unknown';
        const prodName = it.productName || it.product?.name || 'منتج';
        const storeName = it.storeName || ord.storeName || 'متجر اوردارك';
        const existingProd = topProductsMap.get(prodId);
        if (existingProd) {
          existingProd.quantitySold += qty;
          existingProd.ordersCount += 1;
          existingProd.totalSavingsGranted = roundCurrencyEgp(
            existingProd.totalSavingsGranted + lineSavings
          );
        } else {
          topProductsMap.set(prodId, {
            productId: prodId,
            productName: prodName,
            storeName,
            quantitySold: qty,
            ordersCount: 1,
            totalSavingsGranted: lineSavings,
          });
        }
      }

      if (it.appliedDiscountId) {
        if (!perDiscountOrdersMap.has(it.appliedDiscountId)) {
          perDiscountOrdersMap.set(it.appliedDiscountId, new Set<string>());
        }
        perDiscountOrdersMap.get(it.appliedDiscountId)!.add(ord.id);
        perDiscountSavingsMap.set(
          it.appliedDiscountId,
          roundCurrencyEgp((perDiscountSavingsMap.get(it.appliedDiscountId) || 0) + lineSavings)
        );
      }
    }

    if (orderSavings === 0 && typeof ord.promotionSavings === 'number' && ord.promotionSavings > 0) {
      orderSavings = roundCurrencyEgp(ord.promotionSavings);
    }
    if (orderSavings === 0 && typeof ord.discount === 'number' && ord.discount > 0) {
      orderSavings = roundCurrencyEgp(ord.discount);
    }

    totalDiscountValueGranted = roundCurrencyEgp(totalDiscountValueGranted + orderSavings);

    if (Array.isArray(ord.appliedDiscountsSummary)) {
      for (const snap of ord.appliedDiscountsSummary) {
        if (!snap?.discountId) continue;
        if (!perDiscountOrdersMap.has(snap.discountId)) {
          perDiscountOrdersMap.set(snap.discountId, new Set<string>());
        }
        perDiscountOrdersMap.get(snap.discountId)!.add(ord.id);
        if (!perDiscountSavingsMap.has(snap.discountId) && snap.savingsAmount > 0) {
          perDiscountSavingsMap.set(snap.discountId, roundCurrencyEgp(snap.savingsAmount));
        }
      }
    }
  }

  const perDiscountStats: PerDiscountPerformance[] = discounts.map((discount) => ({
    discount,
    status: getDiscountLifecycleStatus(discount, nowMs),
    affectedProductsCount: countAffectedProductsForDiscount(discount, products),
    ordersCount: perDiscountOrdersMap.get(discount.id)?.size || 0,
    totalSavingsGranted: perDiscountSavingsMap.get(discount.id) || 0,
  }));

  const topDiscountedProducts = Array.from(topProductsMap.values())
    .sort((a, b) => b.totalSavingsGranted - a.totalSavingsGranted)
    .slice(0, 10);

  return {
    totalDiscounts: discounts.length,
    activeDiscountsCount,
    scheduledDiscountsCount,
    expiredDiscountsCount,
    inactiveDiscountsCount,
    discountedProductsCount,
    totalDiscountValueGranted,
    topDiscountedProducts,
    perDiscountStats,
  };
}
