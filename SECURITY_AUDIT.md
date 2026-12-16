# Security audit — ordark-faqus

Scope: the whole client app, `firestore.rules`, `storage.rules`, every route in `api/`, the admin gate, the order flow, the payment/PIN path, secret handling and input validation.
Commit audited: `4e8ebc2` (main, 16 Dec 2026).
Method: full read of every file in `api/`, both rules files, the auth/admin code, the order, coupon and wallet services; then dynamic checks with the existing test harness. Nothing was deployed and nothing was written to the live Firebase project.

Rating scale: **Critical** = money or customer data can be taken by an outsider; **High** = an outsider can break the business flow or read other customers' data; **Medium** = a control does not do what it appears to do, or the app silently misbehaves; **Low** = hardening.

---

## Summary

| # | Severity | Finding | Where |
|---|----------|---------|-------|
| 1 | High | A failed order write returns HTTP 200 with a fabricated order and a PIN. The customer sees "order placed", nothing is stored, no admin ever sees it. | `api/create-order.ts:902-951` |
| 2 | High | Anyone, with no login, can create order documents directly in Firestore, and anyone can read any guest order by id (name, phone, address, GPS). | `firestore.rules:297-307` |
| 3 | High | Those anonymous guest orders are capped per phone number, so 3 fake orders block a real customer's phone from ordering. | `firestore.rules:307` + `api/create-order.ts:532-558` |
| 4 | High | `/customer_profiles/{phone}` is writable with no login for **any** phone number: an outsider can overwrite another customer's name, address and GPS in the admin CRM. | `firestore.rules:282-292` |
| 5 | Medium | Client admin check treats an unverified email as admin; server rules require `email_verified`. Client and server disagree. | `src/firebase/config.ts:120-131`, `src/context/AuthContext.tsx:107,158,264,521` |
| 6 | Medium | Operator password `15112026` is hardcoded in the client bundle, twice (financial reports, order deletion). | `src/services/orderHelpers.ts:21`, `src/pages/admin/ReportsTab.tsx:28` |
| 7 | Medium | Coupons that are missing or deactivated in Firestore still apply, from a hardcoded fallback table. `FIRST50` is not first-order-only. | `api/create-order.ts:119-145,481-499` |
| 8 | Medium | Idempotency, phone binding and coupon redemption fall back to per-instance in-memory maps. On Vercel each instance has its own map. | `api/create-order.ts:353-359,911-941` |
| 9 | Medium | Delivery-PIN confirmation can be satisfied in the browser without the server, using a weak public hash. | `src/services/orderService.ts:426-471`, `src/services/orderHelpers.ts:32-46` |
| 10 | Medium | App Check is off unless `ENFORCE_APP_CHECK=true`; a missing token passes. | `api/_admin.ts:161-198` |
| 11 | Medium | PIN pepper falls back to a constant string when `PIN_HMAC_SECRET` is absent; only a log warning. | `api/_admin.ts:327-340` |
| 12 | Medium | The Firestore rules test suite tests a hand-written JavaScript copy of the rules, not the rules. The copy has already drifted from `firestore.rules`. | `src/__tests__/firestoreRules.test.ts:130-200,636-712` |
| 13 | Low | Rate limits fall back to in-process counters, and the client IP comes from the first `X-Forwarded-For` segment. | `api/_admin.ts:62-67,226-274` |
| 14 | Low | Requests with no `Origin` header skip the CSRF check. | `api/_admin.ts:107-117` |
| 15 | Low | Admin allowlist is duplicated in five places, including four hardcoded emails. Rotating an admin needs a rules deploy plus three code edits. | `firestore.rules:19-24`, `storage.rules:12-17`, `api/_admin.ts:303-308`, `src/firebase/config.ts:110-118`, `src/context/AuthContext.tsx:61-69` |
| 16 | Low | `isAdmin()` trusts `token.admin == true` without requiring a verified email, while the other branches do require it. | `firestore.rules:15-27` |
| 17 | Low | Plaintext delivery PINs are stored indefinitely in `orders_private` and in `order_idempotency`. | `api/create-order.ts:787,857` |
| 18 | Low | Store rating is recomputed from at most 200 reviews, so busy stores get a wrong average. | `api/reviews.ts:122-140` |
| 19 | Low | `users/{uid}` accepts any extra field from the owner (no `hasOnly`), so a user can park arbitrary data in their doc. | `firestore.rules:259-269` |
| 20 | Low | CSP allows `unsafe-inline` scripts and there is no `frame-ancestors`; `X-Frame-Options` is only set by the API routes, not on pages. | `vercel.json:36-40`, `api/_admin.ts:101-105` |

The two findings Ibrahim will care about most: **#1** (orders can vanish while the customer is told they succeeded) and **#4** (anyone can rewrite a customer's address in the admin panel).

---

## 1. High — a failed order write is reported as a successful order

`api/create-order.ts:727-951`

The whole Firestore transaction is wrapped in `try { ... } catch (txErr) { ... }`. Only two error codes are re-thrown (`COUPON_ALREADY_USED`, `PHONE_ALREADY_BOUND`). Every other failure — Firestore outage, quota exceeded, permission error, transaction contention — falls through to lines 911-951, which build a *new* order document in memory and return:

```json
{ "ok": true, "persistedOnServer": false, "order": { ... , "deliveryPin": "1234" } }
```

What actually happens for the customer and the shop:
- The checkout screen gets `ok: true` and shows the order number and PIN. `src/services/orderService.ts:139` only treats the response as server-side when `persistedOnServer === true`, so the client then tries its own `setDoc` — but that write goes through the client rules path, which requires the full `isValidNewOrder` schema and will reject most real orders (see #2), and it is wrapped in a 6.5s timeout with the error swallowed (`orderService.ts:283-305`).
- No admin notification, no `orderNumber` from the counter, no audit log, no phone binding, no customer-profile update. The order simply does not exist, and the customer believes it does.

Fix: never return 200 when the write did not happen. In the catch at line 902, re-throw, and return `503` with a retry message (`SERVER_MESSAGES.INTERNAL_ORDER_ERROR`). Delete the stateless fallback block at 911-951 entirely; a serverless instance has no memory worth trusting. If the intent was "keep taking orders during an outage", that needs a durable queue (write to a Cloud Tasks queue or a dead-letter collection), not an in-memory order.

## 2. High — unauthenticated order creation and guest-order reads

`firestore.rules:297-307`

```
allow get: if isAdmin()
  || (isSignedIn() && resource.data.customerId == request.auth.uid)
  || (resource.data.customerId is string && resource.data.customerId.matches('^guest-01[0125][0-9]{8}$'));
allow create: if isAdmin() || isValidNewOrder(request.resource.data, orderId);
```

`isValidNewOrder` (`firestore.rules:108-138`) accepts `customerId` matching `^guest-01[0125][0-9]{8}$` with no `isSignedIn()` requirement. So:

- **Anyone on the internet** can write an order document straight to Firestore with the public web API key (`firebase-applet-config.json` is public by design). Prices are bounded (0..100000) but chosen by the client, items are free-form, and `storeName`, `deliveryAddress`, `customerPhone` are attacker-chosen. There is no App Check requirement in the rules and no rate limit on the Firestore path (the limits in `api/create-order.ts` only protect the API route).
- **Anyone** can read a guest order by id without logging in. That document holds `customerName`, `customerPhone`, `deliveryAddress` and `deliveryCoordinates` (GPS). Order ids are UUIDs from the server, but the client fallback path generates `order-<epoch-ms>-<5 base36 chars>`, so the id space is guessable in principle.

Fix: require auth for guest orders. Either (a) require `isSignedIn()` on create and use anonymous Firebase auth for guest checkout (`signInAnonymously`), or (b) keep guest checkout but put order creation behind the API only (`allow create: if false` for clients) and give the guest a signed tracking token (a random 128-bit `trackingSecret` field, checked on read) instead of a public `get`. Reads should require either the owner or a matching `trackingSecret`, never "any guest id".

## 3. High — a phone number can be blocked from ordering by anyone

`api/create-order.ts:532-558` counts open orders by `customerPhone` and rejects at 3 (`MAX_OPEN_ORDERS_PER_PHONE`). Combined with #2, an outsider creates three fake guest orders using a competitor's (or any customer's) phone number, and that phone then gets `MAX_OPEN_ORDERS_REACHED` on every real order until an admin cancels them.

Fix: the same as #2 (no anonymous order documents), plus make the phone cap apply only to orders that were created through the authenticated API, and give the admin panel a one-click "cancel spam orders by phone" action.

## 4. High — the customer CRM can be rewritten by anyone

`firestore.rules:282-292`

```
allow create: if isAdmin() || isValidCustomerProfileFields(request.resource.data, phone);
allow update: if isAdmin() || (isValidCustomerProfileFields(...) && ordersCount >= ..., totalSpent >= ...);
```

No `isSignedIn()`. The write is done client-side in `src/services/customerProfileService.ts:353-378` with `setDoc(..., { merge: true })`, so the path is live and reachable: any visitor can write `/customer_profiles/<any phone>` with their own `name`, `address`, `gpsLocation` (with `consentGranted: true`) and inflated `ordersCount`/`totalSpent`. The admin "Customers" tab and delivery use this record. An attacker can therefore move a real customer's delivery address, plant a GPS point, or make a customer look like a VIP.

Fix: move this write into the order API (it already runs a transaction that touches `customer_profiles` in `api/create-order.ts:807-836`) and set `allow create, update: if isAdmin()` in the rules. If a client write must stay for the offline path, require `isSignedIn()` **and** `request.auth.token.phone_number == phone`, and drop `gpsLocation` from client writes.

## 5. Medium — client and server disagree about who is admin

`src/firebase/config.ts:120-131` and `src/context/AuthContext.tsx:107,158,264,521`

```ts
const email = (user.email || '').toLowerCase().trim();
if (email && KNOWN_ADMIN_EMAILS.has(email)) return true;   // no emailVerified check
```

The rules (`firestore.rules:18-24`) and the API (`api/_admin.ts:313-321`) both require `email_verified === true`. The client does not. Consequences:

- A newly registered account using one of the four allowlisted addresses (any of them that is not yet registered in Firebase Auth) gets the admin dashboard, the admin tabs, and the client-side "financial reports" prompt. Every data read behind it fails with `permission-denied`, so this is a UI/consistency bug today, not a data breach — but it is the kind of gate that becomes a breach the moment one admin read moves to a client-only check or a new API route forgets `isVerifiedAdmin`.
- It also means the owner can be locked out of the dashboard while the rules would have allowed him (if `email_verified` is false, the client now hides admin UI after the fix but the server allows it).
- `userProfile.role === 'admin'` is a third, independent path into `isAdmin` (`AuthContext.tsx:521-526`).

Fix: one shared predicate, used by all five places: `isAdminIdentity({ email, emailVerified, adminClaim, profileRole })` requiring `emailVerified === true` for the email path, exactly like the rules. Add it to `shared/` so the client and `api/_admin.ts` use the same function, and add the test in `src/__tests__/securityAuditFindings.test.ts` that pins it.

## 6. Medium — hardcoded operator password in the client bundle

- `src/services/orderHelpers.ts:21` — `const ORDER_DELETION_PASSWORD = '15112026';` gates `deleteOrderById` / `deleteOrdersBulk`.
- `src/pages/admin/ReportsTab.tsx:28` — `export const FINANCIAL_REPORTS_PASSWORD = '15112026';` gates the financial reports tab.

Both strings are in the shipped JS. Anyone who opens devtools can read them. Neither is a real access control (deletion still needs the admin claim through the rules), so today this is a leaked credential and a false sense of safety: the owner believes a password protects his financials and his delete button.

Fix: delete both constants. Keep the confirmation dialog (a typed word or a checkbox) as a speed bump, and rely on the admin claim for authority. If a real second factor is wanted, that is what `REQUIRE_ADMIN_MFA` in `api/_admin.ts:317` is for — turn it on instead. Treat `15112026` as burned and do not reuse it anywhere.

## 7. Medium — coupons that were switched off still work

`api/create-order.ts:119-145` defines `FALLBACK_COUPONS` (`FAQOUS25`, `FAQOUS20`, `FIRST50`) and `api/create-order.ts:481-499` resolves the coupon from `INITIAL_OFFERS` / `FALLBACK_COUPONS` **before** the database read. The DB read at 579-606 only *overrides* the fallback when the code exists in `offers`; if the code is absent, inactive or the read failed, the hardcoded 20/25% or 50 EGP still applies. Deactivating a code in the admin panel therefore does not stop it.

Also `calculateOrderTotals` takes `isFirstOrderEligible` and ignores it (`_isFirstOrderEligible`, line 167), and `firstOrderFreeDeliveryApplied` is hardcoded `false` (line 333). So `FIRST50` is a plain "50 EGP off any order over 200" coupon, gated only by the `coupon_redemptions` doc per uid — a new account gets it again.

Fix: resolve coupons from Firestore only. If the DB is unavailable, fail the coupon (keep the order, drop the discount) and tell the customer. Wire `isFirstOrderEligible` to a real count of the user's delivered/paid orders, or delete the parameter so the code stops implying a rule it does not enforce.

## 8. Medium — in-memory fallbacks that do not hold on Vercel

`api/create-order.ts:353-359` keeps `memoryIdempotencyCache`, `memoryCouponRedemptions` and `memoryPhoneBindings` per process; the fallback path at 911-941 relies on them. Serverless runs many instances in parallel and recycles them, so:

- the same `idempotencyKey` can create two orders on two instances;
- `FIRST50` can be redeemed once per instance;
- the phone-to-uid binding can be bypassed by landing on a fresh instance;
- the maps grow without eviction in a warm instance (a slow memory leak; `memoryIdempotencyCache` stores a full order snapshot plus the PIN per key).

Fix: all three must be Firestore-backed (`order_idempotency`, `coupon_redemptions`, `phone_registry` already exist and are already written inside the transaction). The in-memory versions should only exist behind `process.env.VITEST === 'true'`, as `checkRateLimit` does.

## 9. Medium — delivery confirmation can be satisfied in the browser

`src/services/orderService.ts:426-471`: on any API error, `verifyOrderDeliveryPin` falls back to `matchesLocalPin()`, which compares against `memoryCustomerPins`, `orderContext.deliveryPin`, or `computeOrderDeliveryPinHash(orderId, pin)` — all client-side. `src/services/orderHelpers.ts:32-46` is a 64-bit FNV-style hash with a fixed public salt, not a password hash. Orders created through the client fallback store that hash in a document the customer can read, so the 4-digit PIN is recoverable offline in 10,000 guesses.

Today the delivered status still needs the admin claim (`firestore.rules:309-323`), so this does not hand anyone a free order. It does mean the PIN is not the proof of delivery it looks like: the admin screen can say "PIN verified" based on a browser calculation.

Note also that `fetchCustomerOrderPin` and `verifyOrderDeliveryPin` are currently referenced nowhere in the app (see the cleanup branch) — the whole path may be dead.

Fix: the PIN must be verified only by `api/verify-delivery-pin` (which already exists and is admin-only). Delete `matchesLocalPin`, delete `computeOrderDeliveryPinHash`, and treat a network error as "cannot verify now, try again" rather than "valid".

## 10. Medium — App Check is opt-in

`api/_admin.ts:161-198`: if `x-firebase-appcheck` is missing and `ENFORCE_APP_CHECK !== 'true'`, the function returns `true`. An invalid token also returns `true` when not enforcing. The client only sends a token when `VITE_RECAPTCHA_SITE_KEY` is set (`src/firebase/config.ts:43-62`), and `.env.example` leaves it blank. So the bot protection described in the docs is off in the default configuration.

Fix: default to enforcing (`const enforceStrict = process.env.ENFORCE_APP_CHECK !== 'false'`), set `VITE_RECAPTCHA_SITE_KEY` in Vercel, and add a startup warning when it is missing.

## 11. Medium — PIN pepper falls back to a constant

`api/_admin.ts:327-340`: with neither `PIN_HMAC_SECRET` nor `FIREBASE_SERVICE_ACCOUNT_KEY` set, `getPinHmacSecret()` returns the literal `'orderak-faqous-dev-pin-hmac-secret-key'` and only logs a warning in production. Every PIN hash would then be reproducible by anyone with the code plus a copy of the hash. `orders_private` also stores the plaintext PIN (#17), so the hash is not the only exposure.

Fix: throw in production when no secret is configured, and fail the request rather than degrade. Keep the constant for tests only, behind `VITEST`.

## 12. Medium — the rules tests do not test the rules

`src/__tests__/firestoreRules.test.ts:636-712`: when no emulator is reachable (which is the case in this environment and in CI, since `ci.yml` runs plain `npm test` with no `firebase emulators:exec`), the suite falls back to `createRulesBackedEnv(rulesContent)` — a hand-written JavaScript re-implementation of the rules (`isValidNewOrder`, `isAdmin`, …) defined earlier in the same file.

The copy has drifted from the real rules. Comparing the two today:

| Check | `firestore.rules` | JS mirror in the test |
|---|---|---|
| guest `customerId` | `^guest-01[0125][0-9]{8}$` | `^guest-[A-Za-z0-9_-]{3,80}$` |
| `orderNumber` length | 4..40 | 3..40 |
| `customerName` length | 2..120 | 1..120 |
| `deliveryAddress` length | 5..400 | 2..500 |
| `storeName` max | 150 | 160 |
| `deliveryPin` forbidden | yes | not checked |

So "12 test files, 114 tests, all green" does not prove the deployed rules behave that way — and the mirror is *more permissive* than the real rules on the guest branch, which is exactly the branch behind findings #2 and #3.

Fix: run the emulator in CI (`firebase emulators:exec --only firestore "npm test"`) with `FIRESTORE_EMULATOR_HOST` set, and delete the JS mirror once it is no longer the fallback. Until then, add the static posture tests in `src/__tests__/securityAuditFindings.test.ts`, which read `firestore.rules` as text and assert the invariants.

## 13. Low — rate limits that a caller can dodge

`api/_admin.ts:226-274` uses Firestore transactions when service-account credentials exist, otherwise a per-process `Map`. `api/_admin.ts:62-67` takes the client IP from the **first** `X-Forwarded-For` segment, which is the value the client sent if the proxy appends rather than overwrites. Vercel overwrites, so this is mostly fine in production, but the fallback counter means a cold instance starts from zero.

Fix: keep the Firestore limiter, and key on `req.socket.remoteAddress` plus the *last* XFF hop, or use Vercel's `x-real-ip`.

## 14. Low — no-Origin requests skip CSRF

`api/_admin.ts:107-117`: with no `Origin` header, the request is allowed unless `sec-fetch-site` says cross-site. Browsers always send `Origin` on cross-site POSTs, so the practical risk is limited, and every route also needs a Bearer token. Worth tightening anyway: reject POSTs with no `Origin` unless `sec-fetch-site: same-origin`.

## 15. Low — admin allowlist in five places, four hardcoded emails

`firestore.rules:19-24`, `storage.rules:12-17`, `api/_admin.ts:303-308`, `src/firebase/config.ts:110-118`, `src/context/AuthContext.tsx:61-69`. Confirmed as described in the brief. `info.orderlek@gmail.com` is an address the owner controls; the other three are not obviously tied to a mailbox he controls (`admin@orderak.com` in particular).

Fix: keep the claim (`admin: true`, set by `scripts/set-admin-claim.ts`) as the single source of truth, and treat the email list as a bootstrap fallback only in the rules, not in four files. If the list stays, at least move it to one `shared/admin.ts` module consumed by `api/` and the client, and generate the rules fragment from it.

Related: `scripts/set-admin-claim.ts:40-44` sets the claim even when the email is unverified (it only warns). `api/_admin.ts` will then refuse that admin, while the rules will accept it (`token.admin == true`, see #16).

## 16. Low — `token.admin` skips the verification check

`firestore.rules:15-27` accepts `request.auth.token.admin == true` on its own, while the email branches require `email_verified`. That is a deliberate-looking inconsistency: an admin claim issued to an unverified account works in Firestore and fails in the API.

Fix: require `email_verified` (or a second factor) for the claim branch too, matching `isVerifiedAdmin`.

## 17. Low — plaintext PINs at rest

`api/create-order.ts:787` stores `customerPinView: plainPin` in `orders_private`, and `api/create-order.ts:857` stores `deliveryPin` in `order_idempotency`. Both collections are deny-all to clients, so this is an insider/backup exposure rather than a public one. `/api/order-pin` exists only to return that plaintext back to the owner (`api/order-pin.ts:79`), and the client does not currently call it.

Fix: store only the hash plus salt. Return the plain PIN once, in the create response, and let the customer ask the shop to re-issue it (regenerate + notify) rather than reading it back forever.

## 18. Low — store rating from a 200-review sample

`api/reviews.ts:122-140` recomputes `ratingScore` from `limit(200)` reviews, so once a store passes 200 reviews the average is a sample, not the truth, and it silently moves as reviews are added. Fix: keep an incremental aggregate (`ratingSum`, `ratingCount`) updated in the same transaction, or paginate the full set.

## 19. Low — unconstrained extra fields on `users/{uid}`

`firestore.rules:259-269` validates only `displayName` and `phoneNumber` and does not use `hasOnly`, so the owner can add any other key with any size to their own document. Fix: `request.resource.data.keys().hasOnly([...])` with the real profile fields.

## 20. Low — CSP and frame headers

`vercel.json:36-40`: `script-src 'self' 'unsafe-inline' ...` and no `frame-ancestors`. `X-Frame-Options: DENY` is only set by the API routes (`api/_admin.ts:101-105`), not on the HTML pages. Fix: drop `unsafe-inline` (Vite can emit hashes/nonces for the inline boot script), add `frame-ancestors 'none'`, and add `X-Frame-Options` to the `/(.*)` header block in `vercel.json`.

---

## What I could not verify

- **No live Firebase project access.** I did not read the deployed rules, the deployed Firestore data, the Vercel environment variables, or whether `PIN_HMAC_SECRET` / `ENFORCE_APP_CHECK` / `VITE_RECAPTCHA_SITE_KEY` are actually set in production. Findings #10 and #11 are therefore "the code allows this"; whether production is currently in that state depends on the Vercel env.
- **No emulator.** The rules tests run against the JS mirror (#12). Findings #2, #3, #4 and #16 are read from the rules text, not executed.
- **No live auth.** I did not try to register an allowlisted email or exercise the admin dashboard against the live project, so #5 is a code-level finding.
- **No payment provider integration exists** in the code: `paymentMethod` is `cash_on_delivery` only (`shared/index.ts`, `firestore.rules:119`), and `paymentStatus` moves to `paid` when the PIN is verified. The "payment path" in the brief is the cash-on-delivery + wallet-credit path, which is what I audited. If a card gateway is planned, that is a new surface (and the wallet balance should then never be client-writable — it already is not).

## Recommended fix order

1. #1 (never report an unwritten order as success) — smallest change, biggest customer-facing risk.
2. #2 + #3 (no anonymous order documents; guest tracking by secret) — one rules change plus a client change; also unlocks #12's real test coverage.
3. #4 (CRM writes server-side only).
4. #5 + #6 (one shared admin predicate; delete the shipped password).
5. #7 + #8 (coupons from Firestore only; drop the in-memory fallbacks).
6. #9, #10, #11, #17 (PIN and App Check hardening).
7. #12 (run the emulator in CI, delete the mirror).
8. The Low items as a batch.

Each of these is a separate small commit on a branch off `main`; nothing here should be bundled with the code cleanup.
