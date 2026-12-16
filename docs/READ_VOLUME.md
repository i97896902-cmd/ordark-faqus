# Read volume: where the quota goes, and what to do about it

Tonight the site ran out of Firestore reads. This is the inventory of what each screen reads, the writes that happen on reads, and the order to fix them in. Nothing here is applied yet; it is the plan for the next change.

Firestore bills per document read. A `limit(100)` query that returns 100 documents costs 100 reads, and a live `onSnapshot` on the same query re-reads the whole window on every change it delivers.

## What each screen reads today

| Screen | Query | Docs per load | File |
|---|---|---|---|
| Home / store list | `stores` limit 100 | up to 100 | `src/services/storeService.ts:73` |
| Home | `discounts` limit 100, live | up to 100, re-read on every change | `src/services/discountService.ts:233,320` |
| Home | `offers` limit 50 | up to 50 | `src/services/offerService.ts:26` |
| Home | `settings/platform_settings` + `banners` | small | `src/services/adminService.ts:307`, `src/services/bannerService.ts` |
| Store page | `products where storeId` paged 100 at a time, up to 6 pages | up to 600 | `src/services/productService.ts:96-140` |
| Store page | `reviews where storeId` limit 100, live | up to 100 | `src/services/reviewService.ts:320` |
| Customer orders | `orders where customerId` limit 100, live | up to 100, re-read on every change | `src/services/orderService.ts:587-591` |
| Admin orders board | `orders` limit 100, live | up to 100, re-read on every change | `src/services/orderService.ts:720` |
| Admin customers | `customer_profiles` limit 100, live | up to 100 | `src/services/customerProfileService.ts:436` |
| Admin reviews | `reviews` limit 100 | up to 100 | `src/services/reviewService.ts` |
| Admin reports | orders 50 + products 50 + stores 50 + offers 50, per collection, several times | 200+ per report view | `src/services/adminService.ts:221-224,623-690` |
| Wallet | `wallet_transactions` limit 30 | 30 | `src/services/walletService.ts` |

Two multipliers make this worse than the table:

1. **Live listeners re-read the whole window on every change.** The admin orders board is the worst case: every order status change re-delivers up to 100 order documents to every open admin tab. An admin leaving the dashboard open all evening is a steady read stream.
2. **Some reads write.** `getStores()` and `getProductsByStore()` re-seed missing documents and rewrite logo/cover fields *during a read*, for admins only (`storeService.ts:82-107`, `productService.ts:125-146`). Opening the site as an admin writes dozens of documents per page load. That is write volume on top of read volume, and it is why an admin browsing the catalogue is expensive.

## The fix, in order

1. **Stop writing during reads.** Move the seed/repair writes out of `getStores` and `getProductsByStore` into an explicit admin action (a "repair catalogue" button) or a one-off script. Pure win: no behaviour change for customers, and it removes the write amplification.
2. **Cache the catalogue and serve it first.** Persist the last good `stores`, `products per store`, `offers` and `discounts` to `localStorage` with a timestamp, and on a repeat visit inside a 10 minute window answer from the cache and refresh in the background. A food app has heavy repeat traffic inside one evening; this is the single biggest cut. It also gives every screen something to show when a read is refused.
3. **Narrow the live windows.** Admin orders: subscribe to open statuses only (`new`, `under_review`, `accepted`, `preparing`, `out_for_delivery`) with `limit(50)`, and load closed orders on demand. Customer orders: keep the owner query but drop to `limit(50)` and page older ones. Each of these needs a matching composite index in `firestore.indexes.json`.
4. **Stop paging the whole product list on the store page.** One page of 100 is enough to open a store; a "show more" button loads the next page. Today a large store reads 200 to 600 documents before the page renders.
5. **Collapse the report reads.** `adminService` runs the same four collection queries several times in one view; fetch once per view and reuse.
6. **Degrade instead of emptying.** Every screen that shows a list needs the treatment the offers page got in `fix/discounts-list-resilience`: keep the last known list, surface that the read failed, and never render "nothing here" for "could not load". `subscribeStoreReviews` already does this on the reviews branch; `storeService`, `productService`, `offerService`, `orderService` and `customerProfileService` still need it.

## How to tell it worked

The Firebase console shows document reads per day. Before/after on one evening of normal traffic is the measure, not a code review. `api/_logger.ts` already logs structured events; a read-failure counter per collection would make the next quota incident visible before the site goes down.
