# AI Agent Guide — Nidavellir

**Read this before adding or changing app features.** Keep mock demo, live API, payments, navigation, and docs aligned so the college demo stays stable and the live switch stays one config flip away.

Related: `PROJECT_INSIGHTS.md` (incl. **Craft patterns**), `ARCHITECTURE.md`, `apps/mobile/src/config/appConfig.ts`.

---

## Non‑negotiables

1. **No Expo** — bare React Native Community CLI only (`apps/mobile/ios`, `apps/mobile/android`).
2. **No secrets in git** — no real JWT, Razorpay live keys, Mongo URIs, or Keychain dumps.
3. **Money paths are critical** — orders + payments must not silently invent “paid” results when `dataSource === 'api'`.
4. **Branch on `intent.demoMode`** for Razorpay UI (demo sheet vs `react-native-razorpay` + `/confirm`).
5. **New Architecture stays off** until libs are stable (see Podfile / `gradle.properties`). Character Vault uses `react-native-filament` on the old arch first; do not flip New Arch solely for Filament.
6. **Prefer repository + Redux patterns already in the app** — do not invent parallel data layers.
7. **Never create a git commit unless the user explicitly asks** in that message (words like “commit”, “create a commit”, “push”, “open a PR”). Draft commit message lines / `git status` summaries are fine; do **not** run `git commit` or `git push` on your own. **Not** authorization: “implement the plan”, finishing todos, docs-on-finish, or a plan row that mentions a PR — still wait for an explicit ask. If unclear, ask first. Same after “give me commit lines” — lines only, no commit. Cursor rule: `.cursor/rules/nidavellir-no-commit-unless-asked.mdc`.

---

## Live API switch (single source of truth)

File: `apps/mobile/src/config/appConfig.ts`

| Setting | College demo | Live / UAT |
|---------|--------------|----------------|
| `dataSource` | `'mock'` | `'api'` |
| `allowMockFallback` | `true` | `false` |
| `appEnvironment` | n/a | `'production'` (store), `'uat'`, or `'local'` |
| `apiBaseUrl` | derived | production `https://ni-avellir.onrender.com/api/v1`, UAT `https://nidavellir-api-uat.onrender.com/api/v1`, local Android `10.0.2.2:4000` / iOS `localhost:4000` |
| `apiKeepAliveIntervalMs` | n/a | `20 * 60 * 1000` — silent `/health` while app is foregrounded |

**Render Free cold starts:** `AppBootstrap` fires `pingApiHealth()` in parallel (non-blocking) and starts `startApiKeepAlive()` (`wakeApiServer.ts`). Spinner only waits for session hydrate + cart refresh.

Also required on the server: Mongo, JWT secrets, Razorpay Test then Live keys (`apps/api/.env.*`).

**AI assistant env (optional LLM):** `AI_ENABLED=true`, `OPENAI_API_KEY` (Groq or OpenAI), `OPENAI_BASE_URL` (e.g. `https://api.groq.com/openai/v1`), `OPENAI_MODEL`. Without a key, stub intents still call real commerce tools. See `apps/api/src/modules/ai/AI_BACKEND_CONTRACT.md`.

### Fresh clone must run

```bash
npm install
npm run setup
```

**Live stack (current default — `appConfig.dataSource: 'api'`):**

```bash
npm run dev:api
npm run seed --workspace apps/api
npm run dev          # Metro
npm run android      # or ios (+ pod install first time)
```

Confirm API: `curl -sS -m 90 https://ni-avellir.onrender.com/health` (production), `curl -sS -m 90 https://nidavellir-api-uat.onrender.com/health` (UAT), or `curl -s http://localhost:4000/health` (local)  
Postman: `API_DETAILS.live.example.md` · `python3 scripts/generate-api-details-local.py --live`  
Local JWT/cURLs (gitignored): `python3 scripts/generate-api-details-local.py`

**College mock (no Mongo):** set `dataSource: 'mock'`, then `npm run dev` + device only.

Do not invent alternate entrypoints. Root `dev` = mobile Metro. Root `dev:api` = Express (needs Mongo).

### Navigation rules (shop / auth)

- Prefer `goBackOrHome` / `resetToMainTabs` / `resetToOrders` from `lib/navigation.ts` over bare `goBack` or `navigate('MainTabs')` after checkout.
- Guest “Login / Signup” uses `openLogin`; signed-out users return via Login back → `enterGuest` (do not leave the app).
- Logout uses `signOutAndClearSession` → guest shop (not Onboarding).
- Order confirmation must reset the stack (no back into Checkout/PDP).
- **Guest may browse + cart.** Checkout and wishlist require login (`lib/authGates.ts` / `lib/wishlistActions.ts` → `openLogin`).

Checklist when flipping live:

1. API running + seeded products (serviceability + coupons via seed).
2. Mobile `dataSource: 'api'`, `allowMockFallback: false`, `appEnvironment: 'production'` or `'uat'`. Reload after changing it.
3. Auth tokens via `sessionTokens` + Keychain hydrate in `AppBootstrap`. The Keychain entry is per `appEnvironment`, so a production login is not sent to UAT. A failed refresh clears that environment's tokens.
4. Guest cart: `X-Guest-Session` header; `POST /cart/merge` after login.
5. SMS: `SMS_PROVIDER` + MSG91/Twilio keys, or `SMS_DEMO_MODE=true` for dev and UAT. That flag returns `demoCode`; the verify screen shows it. Leave it off on production. The verify screen must not send a second OTP on open when it already has the code.
6. Razorpay: real keys → `demoMode: false` → native Checkout → `/confirm`.
7. Rebuild native app after native dependency changes; run `ensure-mobile-node-modules.js` + `pod install` when needed.
8. AI assistant (optional): `AI_ENABLED` + `OPENAI_*` on API; mobile Home **AI** / Account **Ask Niðavellir**; voice needs mic permission + native rebuild. Live Render chat model is `llama-3.3-70b-versatile`. Camera search needs `OPENAI_VISION_MODEL` (`meta-llama/llama-4-scout-17b-16e-instruct`) because that chat model cannot see images.
9. Store locator: `features.storeLocator` in `appConfig`; header pin → `StoreLocator`; API `GET /api/v1/stores` + `GET /api/v1/stores/geocode` (free chain: Open-Meteo → Photon → builtin cities → Nominatim). Mobile falls back to Open-Meteo/builtin if API geocode fails. Logo at `apps/mobile/assets/brand/logo.png` (BrandMark letter-N until `USE_BRAND_LOGO_PNG`). WebView + Leaflet/OSM — no paid map key / no native rebuild for map. Seed pins via `npm run seed` or ops-only `npm run seed:ops --workspace apps/api`.
10. **Orders list/detail require JWT** — `GET /api/v1/orders` and `GET /api/v1/orders/:id` never return data without `userId` (no anonymous full-catalog dump).
11. **Character Vault** (v1 done): `features.characterVault` → Home teaser under Drop Zone → `CharacterVault`. Roster in `features/characters/characterRoster.ts`; local GLBs need `metro.config.js` `assetExts: glb`. Never mount Filament `<Animator>` unless `enableIdleAnimation` (0-clip = fatal). Visit CTA → Products PLP `{name}'s Vault`. Heimdall: `openCharacterVault` + AI `navigate` screen `CharacterVault`. Keep New Arch off.
12. **All Reviews:** PDP teaser (2 rows) + **View all** (hidden when empty) → `ProductReviews`. Write review is a centered modal (`WriteReviewModal`), not a bottom sheet. Create uploads a local profile photo so other users can see avatars. Authors `DELETE /reviews/:id`.
13. **Visual search (v1):** `features.visualSearch` → Search/Home camera → `POST /api/v1/products/visual-search` (multipart `image`, not persisted, 10/minute/IP). Vision uses `OPENAI_VISION_MODEL` or, if unset, `OPENAI_MODEL`. Live Render sets both: text chat model plus a vision model. No key or a text-only model → empty + `vision_unavailable` (never invent SKUs). After a prompt or model change, run `npm run eval:visual-search --workspace apps/api` on seeded local Mongo (refuses Atlas). Native rebuild after Info.plist camera/library copy changes.
14. **For you Home rail (v1):** `features.personalizedHome` → `GET /api/v1/products/for-you?recentIds=` (optional JWT + wishlist/orders). Guests/no signals → bestsellers. Does not replace Deals/Bestsellers/Also like.
15. **Anime facet:** use `tag: 'anime'` / `?tag=anime` for Home/Categories/drawer — never `q=anime` alone (name search misses tag-only hits) and never a fifth product category enum.
16. **Render and branches:** `render.yaml` describes production only (`nidavellir-api`, branch **`todo`** — matches the live dashboard). UAT is the separate dashboard service `nidavellir-api-uat` on branch `uat` (`https://nidavellir-api-uat.onrender.com`, Atlas database `nidavellir_uat`). Do not add UAT to the blueprint. Pushing `todo` deploys production API only; it does **not** deploy UAT. The phone switches with `appEnvironment` in `appConfig.ts` (`production` / `uat` / `local`); reload the app after changing it. Store builds stay `production`. Both servers mount the same routes from `app.ts`. Copy Resend, Razorpay Test keys, and `OPENAI_*` onto UAT. Keep JWT secrets, `MONGODB_URI`, `API_BASE_URL`, `NODE_ENV`, and `RAZORPAY_WEBHOOK_SECRET` different. Do not push `Nidavellir` or `uat` directly. CI runs on every pull request and on push to `Nidavellir` and `uat`. UAT products are anime-themed in `nidavellir_uat` only (same four categories). `npm run theme:uat-catalog --workspace apps/api` rewrites that database in place and refuses any other database name. `npm run seed` on UAT puts the shared demo catalog back.
17. **Checkout money paths:** send `Idempotency-Key` on `POST /orders`; never invent paid without Razorpay capture / verified confirm / webhook. Unpaid `pending_payment` expires after `PENDING_PAYMENT_EXPIRE_MINUTES` (30) via reconciler + Order Details.
18. **Register:** never fail the HTTP response solely because verify-email Resend failed — return tokens + `emailVerification.sent: false`.
19. **Buy now / Payment step:** Buy now adds to cart without success toast; Payment summary scrolls product cards only when count **>3**; Razorpay user-cancel → clear cancel message.
20. **Atomic inventory:** reserve via `orders/inventory.ts` at `POST /orders`; release once when claiming `pending_payment` → cancelled (user cancel or `payment_expired`) or a full refund before ship (`paid` / `confirmed` / `packed` / `processing`). Never decrement stock again on `/confirm` / webhook paid. Do not refund or reverse XP on a return request. When a product has `variants[]`, cart/order lines must include `variantId` and reserve/release that variant’s stock (plus denormalized `product.stock`). Missing `variantId` on appareled products is 422.
21. **Product variants (UAT first):** size/color live on the product doc; PDP requires a selection before ATC. Cart identity is `productId + variantId`. Local `nidavellir_dev` path verified (422 without size; COD order holds size stock). Branch `variants` also includes PLP filters upgrade 1. Still open: PR into `uat`, then `npm run migrate:product-variants --workspace apps/api` (DB `nidavellir_uat` only). Do not run that migrate against production until after a `Nidavellir` promote and `MIGRATE_ALLOW_PRODUCTION=yes`. Size is still not a PLP filter.
22. **Rune rewards:** `GET /api/v1/loyalty` and `POST /api/v1/loyalty/redeem` (JWT + `Idempotency-Key`). 100 / 250 / 1000 XP. Personal ₹50 coupons are claimed on `POST /orders` (server discount, `usageLimit` 1). A free-shipping credit zeroes shipping on the next charged order. Early Drop Zone adds the rest of the eligible pool on `GET /products?collection=drop-zone` when the bearer token is present.
23. **Privacy / Contact / Support:** `PrivacyPolicy`, `Contact`, `Support` (query list), `RaiseQuery` (form), `SupportQueryDetail` (Mark Resolved) on Shop + Auth stacks. Local list via `supportQueryStore`; Sheets via Apps Script (`postToAppsScript` — treat 302 + GET echo as success). Contact tab: `Contact Nidavellir`. Support tabs: `Support Tickets` + `Support Commerce` + `Support Account App` (join on `CaseNumber`). URLs: `contactFormWebhookUrl` / `supportFormWebhookUrl`. Script reference: `apps/api/docs/support-nidavellir-apps-script.js`. Login/Signup Need Help → `RaiseQuery` `{ category: 'Account / Login' }`.

---

## Alignment checklist (every change)

When you **add or change** a screen, feature, API, or payment path, complete the matching rows:

### A. New mobile screen / flow

- [ ] Add route to `apps/mobile/src/app/navigation/types.ts` (`RootStackParamList` or tabs).
- [ ] Register screen in `RootNavigator.tsx` with title / header options.
- [ ] Wire entry points (Profile menu, Cart, deep links, confirmation CTAs).
- [ ] Use `colors` / `spacing` / `typography` from `theme/tokens.ts` (no one-off design systems).
- [ ] Forms: shared validators (`lib/addressValidation.ts` or same pattern) + inline errors.
- [ ] Empty + error + loading states.

### B. New or changed data (products, orders, addresses, cart)

- [ ] Extend **shared** types in `packages/shared` if the contract is cross-app.
- [ ] Mobile: go through `productRepository` (or a dedicated repository), not raw `axios` in screens.
- [ ] Implement **mock fallback** for catalog reads; mark **`critical: true`** for create order / payment confirm.
- [ ] Redux slice: shape complete enough for UI (e.g. orders need line items + address for Order Details).
- [ ] Persist locally only what UX needs until API exists; document “live: sync to `/api/v1/...`”.
- [ ] Checkout / finishOrder: keep Redux + Address book + API payload in sync.

### C. New or changed API endpoint

- [ ] Route under `/api/v1/...`, mounted in `apps/api/src/app.ts`.
- [ ] Controller → service → model; use `AppError` + envelope `{ data }` / `{ error }`.
- [ ] Update mobile repository method + types.
- [ ] Env vars in `.env.*.example` (never commit real values).
- [ ] Note auth requirement (JWT) when auth module lands — client already sends Bearer if token set.

### D. Payments

- [ ] Provider implements `PaymentProvider`; Razorpay keeps HMAC verify.
- [ ] Mobile: `intent.demoMode === true` → demo sheet + `/demo-complete`; `false` → SDK + `/confirm`.
- [ ] Never put `RAZORPAY_KEY_SECRET` in the app.
- [ ] Update `PROJECT_INSIGHTS.md` Razorpay section if behavior changes.

### E. Native modules

- [ ] Add to `apps/mobile/package.json`.
- [ ] Symlink in `scripts/ensure-mobile-node-modules.js` if autolinking needs the mobile `node_modules` path.
- [ ] `pod install` (UTF-8 locale) + Android rebuild.
- [ ] Document rebuild requirement in `PROJECT_INSIGHTS.md` or this file.
- [ ] Character Vault / Filament: keep New Arch off; add `glb` to Metro `assetExts`; never mount Animator on 0-clip models.

### F. Docs agents must keep current

Do this in the same turn the work finishes. Do not wait to be asked. Rule: `.cursor/rules/nidavellir-docs-on-finish.mdc`.

- [ ] Finished feature, fix, or task that changes behavior, an API, payments, Rune XP, navigation, or a TODO/phase row → update the matching docs below.
- [ ] Meaningful behavior → `PROJECT_INSIGHTS.md` and/or this guide. Shopper-visible behavior also → `CHANGELOG.md` Unreleased, and `README.md` if the feature list changed.
- [ ] Phase / TODO changes → `PROJECT_PROGRESS.md`, `TODO.md`, and `CHANGELOG.md`.
- [ ] New screen or API module → `DEVELOPER_GUIDE.md` table.
- [ ] **Craft patterns** — if the change is a production-grade technique good projects usually implement (atomicity, idempotency, reconcile, critical money paths, side-effect resilience, CI quality gates, abuse limits, query indexes, visual search evaluation, seed wipe guard, Rune XP ledger, etc.), add a short entry under **Craft patterns — skills worth knowing** in `PROJECT_INSIGHTS.md`. Describe problem → approach → where. Do not add git/branch/PR badges for these entries; keep them as standing craft notes.
- [ ] Skip when the product did not change (question, commit lines, typo, rename, reverted experiment) or the user said not to touch the docs.

---

## Where things live

| Concern | Path |
|---------|------|
| Mock vs API switch | `apps/mobile/src/config/appConfig.ts` |
| HTTP client + Bearer | `apps/mobile/src/services/api/apiClient.ts` |
| Token stubs / Keychain hook | `apps/mobile/src/services/api/sessionTokens.ts` |
| Catalog / orders / payments repository | `apps/mobile/src/services/data/productRepository.ts` |
| Auth / cart / addresses / orders / reviews repos | `apps/mobile/src/services/data/*Repository.ts` |
| Auth API | `apps/api/src/modules/auth/*` |
| Cart + coupons + serviceability | `cart/*`, `coupons/*`, `serviceability/*` |
| Reviews / notifications | `reviews/*`, `notifications/*` |
| Order emails (Resend / console) | `orders/order-email.ts`, `integrations/email/*` |
| Branded email HTML (verify / reset / order) | `integrations/email/email.factory.ts` |
| Rune XP (1/₹10, ledger, redeem, refund reverse) | `modules/orders/rune-xp.ts`, `rune-xp-ledger.model.ts`, `modules/loyalty/*` |
| Device session label (mobile) | `services/session/deviceLabel.ts` |
| SVG icons (PDP / Account) | `components/ui/AppIcon.tsx` |
| Home YouTube banner | `components/commerce/VideoBanner.tsx` |
| Cached images + placeholder | `components/ui/CachedImage.tsx` |
| Razorpay native open | `apps/mobile/src/services/payments/openRazorpayCheckout.ts` |
| Orders list / details | `features/orders/*` |
| Addresses | `features/addresses/*` |
| Address validation | `lib/addressValidation.ts` |
| Navigation | `app/navigation/*` |
| Express app | `apps/api/src/app.ts` |
| AI assistant API | `apps/api/src/modules/ai/*` (`POST /ai/chat`) |
| Store locator screen | `features/stores/StoreLocatorScreen.tsx` |
| Stores API | `apps/api/src/modules/stores/*` (`GET /stores`, `GET /stores/geocode`) |
| Store repository | `services/data/storeRepository.ts` |
| All Reviews screen | `features/products/ProductReviewsScreen.tsx` |
| Write-review modal | `components/commerce/WriteReviewModal.tsx` |
| Reviews API | `apps/api/src/modules/reviews/*` |
| Visual search API | `POST /products/visual-search` (`products/visual-search.ts`) |
| For you API | `GET /products/for-you` |
| PLP filters upgrade 1 | `GET /products/filters` → `ProductsFilterModal` + `PriceRangeSlider`; apply via `GET /products?minPrice&maxPrice&franchise&minRating&inStockOnly&sort`; size is not a list filter |
| Product variants (UAT first) | PDP size chips → cart/order `variantId`; local cart→COD verified on `nidavellir_dev`; branch `variants` (+ filters) → PR `uat` then `migrate:product-variants` |
| Camera search control | `components/ui/CameraSearchButton.tsx` + `lib/visualSearchPick.ts` |
| Render blueprint branch | `render.yaml` (match dashboard deploy branch) |
| Character Vault screen | `features/characters/CharacterVaultScreen.tsx` |
| Character orbit (Filament) | `features/characters/CharacterOrbitViewer.tsx` |
| Vault roster + GLB requires | `features/characters/characterRoster.ts` + `assets/characters/` |
| Vault Home teaser / preload | `CharacterVaultTeaser.tsx` / `preloadVaultModels.ts` |
| Heimdall open vault tool | `apps/api/src/modules/ai/ai.tools.ts` (`openCharacterVault`) |
| Header brand logo | `assets/brand/logo.png` + `components/ui/BrandMark.tsx` |
| Payments API | `apps/api/src/modules/payments/*` |
| Privacy / Contact / Support | `features/info/PrivacyPolicyScreen.tsx`, `ContactScreen.tsx`, `SupportScreen.tsx`, `RaiseQueryScreen.tsx`, `SupportQueryDetailScreen.tsx` |
| Support categories / validation | `features/info/supportCategories.ts`, `formValidation.ts`, `DatePickerField.tsx` |
| Sheets form submit | `services/support/submitContactMessage.ts`, `submitSupportQuery.ts`, `postToAppsScript.ts`, `supportQueryStore.ts` + `appConfig.*FormWebhookUrl` |
| Support Apps Script (3 tabs) | `apps/api/docs/support-nidavellir-apps-script.js` |

---

## Do / Don’t

**Do**

- Prefer small, production-shaped changes over throwaway demos when the user wants “real app” quality.
- Reuse checkout address validation for any address form.
- Prefill checkout from saved default address + signed-in profile when possible.
- Surface API errors with `getApiErrorMessage` in checkout/payment alerts.

**Don’t**

- Hard-code always-demo payment UI.
- Soft-fallback paid orders when `dataSource === 'api'`.
- Add Expo, EAS, or App Center CodePush.
- Commit `.env` with real secrets.
- Leave Profile menu rows without navigation when the screen exists.

---

## Quick “future live” backlog (do not block college demo)

Most auth/cart/orders live paths are implemented. Still deferred (see `TODO.md`):

- **FCM / APNs** push (in-app notifications inbox already works).
- Custom Resend domain (any recipient beyond `onboarding@resend.dev`).
- Shipment tracking, invoice PDF, automated tests.
- Store builds (Play / TestFlight); paid always-on host if Free cold starts hurt demos.
- Razorpay webhooks + Render Free API + Resend verify email are already shipped (`render.yaml`, `EMAIL_DEMO_MODE=false`).
- Strict `allowMockFallback: false` on staging/prod store builds.
- Character Vault: licensed idle-loop GLBs / more champions / CDN (v1 Filament lobby already shipped).
