import { describe, it, expect } from 'vitest';
import {
  buildRouteUrl,
  getPageDocumentTitle,
  isAppHistoryState,
  parseLocationToRoute,
  routesEqual,
  toHistoryState,
  AppRoute,
} from '../utils/navigation';
import {
  DEFAULT_COURIER_EMAIL_DOMAINS,
  buildDeterministicCourierId,
  isCourierEmailDomain,
} from '../services/courierService';

describe('Browser Navigation & Routing Utilities', () => {
  it('parses clean internal paths accurately for direct links and refreshes', () => {
    expect(parseLocationToRoute('/', '')).toEqual({ page: 'home' });
    expect(parseLocationToRoute('/offers', '')).toEqual({ page: 'offers' });
    expect(parseLocationToRoute('/categories/', '')).toEqual({ page: 'categories' });
    expect(parseLocationToRoute('/about', '')).toEqual({ page: 'about' });
    expect(parseLocationToRoute('/checkout', '')).toEqual({ page: 'checkout' });
    expect(parseLocationToRoute('/profile', '')).toEqual({ page: 'profile' });
    expect(parseLocationToRoute('/favorites', '')).toEqual({ page: 'favorites' });
    expect(parseLocationToRoute('/orders', '')).toEqual({ page: 'orders' });
    expect(parseLocationToRoute('/custom-order', '')).toEqual({ page: 'custom_order' });
    expect(parseLocationToRoute('/admin', '')).toEqual({ page: 'admin_dashboard' });
    expect(parseLocationToRoute('/support', '')).toEqual({ page: 'support' });
    expect(parseLocationToRoute('/join-partner', '')).toEqual({ page: 'join_partner' });
    expect(parseLocationToRoute('/courier', '')).toEqual({
      page: 'courier_portal',
      courierId: null,
    });
    expect(parseLocationToRoute('/courier/courier-123', '')).toEqual({
      page: 'courier_portal',
      courierId: 'courier-123',
    });
    expect(parseLocationToRoute('/store/store-iy', '')).toEqual({
      page: 'store_detail',
      storeId: 'store-iy',
    });
    expect(parseLocationToRoute('/track/order-998', '')).toEqual({
      page: 'order_tracking',
      orderId: 'order-998',
    });
  });

  it('handles Google Search referral query params on root and internal routes cleanly', () => {
    expect(
      parseLocationToRoute('/', '?utm_source=google&utm_medium=organic&srsltid=AfmBOoq123')
    ).toEqual({ page: 'home' });
    expect(
      parseLocationToRoute('/store/store-doner-ali', '?gclid=test123&hl=ar')
    ).toEqual({
      page: 'store_detail',
      storeId: 'store-doner-ali',
    });
  });

  it('supports legacy query-param deep links for backwards compatibility', () => {
    expect(
      routesEqual(
        parseLocationToRoute('/', '?page=store_detail&storeId=store-al-khedewy'),
        { page: 'store_detail', storeId: 'store-al-khedewy' }
      )
    ).toBe(true);
    expect(
      routesEqual(
        parseLocationToRoute('/', '?page=courier_portal&courierId=courier-7'),
        { page: 'courier_portal', courierId: 'courier-7' }
      )
    ).toBe(true);
    expect(parseLocationToRoute('/', '?courierId=courier-9')).toEqual({
      page: 'courier_portal',
      courierId: 'courier-9',
    });
    expect(
      routesEqual(
        parseLocationToRoute('/', '?page=order_tracking&orderId=ord-55'),
        { page: 'order_tracking', orderId: 'ord-55' }
      )
    ).toBe(true);
    expect(
      routesEqual(parseLocationToRoute('/', '?page=offers'), { page: 'offers' })
    ).toBe(true);
  });

  it('resolves /kitchen and /special-request aliases cleanly without 404', () => {
    expect(parseLocationToRoute('/kitchen', '')).toEqual({ page: 'categories' });
    expect(parseLocationToRoute('/kitchen/', '')).toEqual({ page: 'categories' });
    expect(parseLocationToRoute('/kitchens', '')).toEqual({ page: 'categories' });
    expect(parseLocationToRoute('/special-request', '')).toEqual({ page: 'custom_order' });
    expect(parseLocationToRoute('/special_request/', '')).toEqual({ page: 'custom_order' });
    expect(parseLocationToRoute('/', '?page=kitchen')).toEqual({
      page: 'categories',
      storeId: null,
      orderId: null,
      courierId: null,
    });
    expect(parseLocationToRoute('/', '?page=special-request')).toEqual({
      page: 'custom_order',
      storeId: null,
      orderId: null,
      courierId: null,
    });
  });

  it('returns not_found for unknown paths', () => {
    expect(parseLocationToRoute('/non-existent-section/abc', '')).toEqual({
      page: 'not_found',
    });
  });

  it('builds canonical clean URLs and round-trips through parseLocationToRoute', () => {
    const routes: AppRoute[] = [
      { page: 'home' },
      { page: 'offers' },
      { page: 'categories' },
      { page: 'about' },
      { page: 'checkout' },
      { page: 'profile' },
      { page: 'favorites' },
      { page: 'orders' },
      { page: 'custom_order' },
      { page: 'admin_dashboard' },
      { page: 'support' },
      { page: 'join_partner' },
      { page: 'store_detail', storeId: 'store-iy' },
      { page: 'order_tracking', orderId: 'ord-42' },
      { page: 'courier_portal', courierId: 'courier-1' },
    ];

    for (const route of routes) {
      const url = buildRouteUrl(route);
      const [pathname, search] = url.split('?');
      const parsed = parseLocationToRoute(pathname || '/', search ? `?${search}` : '');
      expect(routesEqual(route, parsed)).toBe(true);
    }
  });

  it('simulates Google Search entry -> internal navigation -> Back -> Forward -> Refresh accurately', () => {
    const historyStack: Array<{ state: ReturnType<typeof toHistoryState>; url: string }> = [];
    let pointer = -1;

    // 1. User arrives from Google Search at /?srsltid=google123 (replaceState, no duplicate entry)
    const entryRoute = parseLocationToRoute('/', '?srsltid=google123');
    historyStack.push({ state: toHistoryState(entryRoute), url: '/?srsltid=google123' });
    pointer = 0;

    // 2. User navigates to /offers -> /store/store-iy -> /checkout
    const steps: AppRoute[] = [
      { page: 'offers' },
      { page: 'store_detail', storeId: 'store-iy' },
      { page: 'checkout' },
    ];
    for (const step of steps) {
      const url = buildRouteUrl(step);
      historyStack.splice(pointer + 1);
      historyStack.push({ state: toHistoryState(step), url });
      pointer = historyStack.length - 1;
    }

    const currentEntry = () => {
      const entry = historyStack[pointer];
      if (!entry) throw new Error(`Missing history entry at index ${pointer}`);
      return entry;
    };

    expect(historyStack).toHaveLength(4);
    expect(currentEntry().url).toBe('/checkout');

    // 3. Browser Back -> /store/store-iy
    pointer -= 1;
    expect(isAppHistoryState(currentEntry().state)).toBe(true);
    expect(currentEntry().state.page).toBe('store_detail');
    expect(currentEntry().state.storeId).toBe('store-iy');

    // 4. Browser Refresh at /store/store-iy -> parses cleanly without losing storeId
    const refreshed = parseLocationToRoute(currentEntry().url, '');
    expect(routesEqual(refreshed, { page: 'store_detail', storeId: 'store-iy' })).toBe(true);

    // 5. Browser Back -> /offers -> Back -> / (Google landing entry)
    pointer -= 1;
    expect(currentEntry().state.page).toBe('offers');
    pointer -= 1;
    expect(currentEntry().state.page).toBe('home');
    expect(pointer).toBe(0); // Next Back naturally exits to Google Search!

    // 6. Browser Forward -> /offers -> /store/store-iy -> /checkout
    pointer += 1;
    expect(currentEntry().state.page).toBe('offers');
    pointer += 1;
    expect(currentEntry().state.page).toBe('store_detail');
    pointer += 1;
    expect(currentEntry().state.page).toBe('checkout');
  });

  it('tags and validates Browser History states and generates descriptive titles', () => {
    const route = { page: 'store_detail', storeId: 'store-iy' };
    const state = toHistoryState(route);
    expect(isAppHistoryState(state)).toBe(true);
    expect(isAppHistoryState(null)).toBe(false);
    expect(isAppHistoryState({ page: 'home' })).toBe(false);

    expect(getPageDocumentTitle(route, 'iY Restaurant & Cafe')).toContain(
      'iY Restaurant & Cafe'
    );
    expect(getPageDocumentTitle({ page: 'offers' })).toContain('العروض');
    expect(getPageDocumentTitle({ page: 'home' })).toContain('أوردرك فاقوس');
  });
});

describe('Courier Email Domain Recognition', () => {
  it('recognizes all default dedicated courier email domains case-insensitively', () => {
    for (const domain of DEFAULT_COURIER_EMAIL_DOMAINS) {
      expect(isCourierEmailDomain(`captain@${domain}`)).toBe(true);
      expect(isCourierEmailDomain(`  CAPTAIN.01@${domain.toUpperCase()}  `)).toBe(true);
    }
  });

  it('does NOT classify regular customer domains or spoofed lookalikes as courier domains', () => {
    expect(isCourierEmailDomain('customer@gmail.com')).toBe(false);
    expect(isCourierEmailDomain('user@yahoo.com')).toBe(false);
    expect(isCourierEmailDomain('attacker@fake-courier.orderak.com')).toBe(false);
    expect(isCourierEmailDomain('attacker@courier.orderak.com.evil.org')).toBe(false);
    expect(isCourierEmailDomain('')).toBe(false);
    expect(isCourierEmailDomain(null)).toBe(false);
    expect(isCourierEmailDomain(undefined)).toBe(false);
  });

  it('builds deterministic, safe Firestore document IDs from courier emails', () => {
    const id1 = buildDeterministicCourierId('Ali.Hassan@courier.orderak.com');
    const id2 = buildDeterministicCourierId('  ali.hassan@COURIER.ORDERAK.COM ');
    expect(id1).toBe(id2);
    expect(id1.startsWith('courier-')).toBe(true);
    expect(id1).toMatch(/^[a-z0-9_-]+$/);
  });
});
