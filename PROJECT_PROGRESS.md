# Project Progress

## Status

The Niðavellir marketplace is **demo-ready on a live hosted API**. Mobile defaults to `dataSource: 'api'` and `appEnvironment: 'production'` against **Render Free** (`https://ni-avellir.onrender.com/api/v1`) + MongoDB Atlas. Set `appEnvironment` to `'uat'` to use `https://nidavellir-api-uat.onrender.com` (database `nidavellir_uat`). Razorpay Test Mode + webhooks are wired. Mock mode remains available for offline college demos. Production Render deploys from branch **`todo`**. UAT deploys from branch **`uat`**.

The shop opens behind onboarding + login/signup. Commerce screens use a light esports theme.

## Completed

### Phase 1–9 (college demo foundation)
See sections below / git history: architecture, monorepo, Express API, RN shop, auth gate, catalog/PDP/account polish.

### Live API (Atlas) + hosted deploy
- Auth JWT, OTP (demo/SMS), Keychain hydrate, server cart + coupons, addresses, wishlist, reviews, notifications, serviceability, orders, cancel/return/exchange.
- Razorpay: intents, native SDK confirm, webhook idempotency, demo-complete blocked when real keys set.
- **Render Free** deploy (`render.yaml` + dashboard branch **`Nidavellir`**, `build:api` / `start:api`) — health OK at `/health`. Verified `GET /products?tag=anime` returns catalog (~35 tagged SKUs).
- Mobile `appEnvironment` picks production, UAT, or local. The committed default is `production`. `apiBaseUrl` follows it. Silent `/health` keep-alive on bootstrap + every 20 min (`wakeApiServer.ts`). Account shows the active name. Sign-in and the guest cart are stored per environment.
- **UAT API** — Render service `nidavellir-api-uat`, branch `uat`, host `https://nidavellir-api-uat.onrender.com`, Atlas database `nidavellir_uat`. Same routes as production. Resend, Razorpay Test keys, and `OPENAI_*` are copied from production. JWT, database URI, `API_BASE_URL`, and the Razorpay webhook secret stay separate.
- Postman/cURL docs: `API_DETAILS.live.example.md` + `generate-api-details-local.py --live`.
- **Anime bundles** — `bundleTag` / `isBundleMain`, `GET /products/bundles`, PDP complete-the-bundle, Home banner slider.
- **Anime Home facet** — `tag=anime` PLP (not a product-type category).
- **Checkout serviceability** — pincode ETA / shipping / COD gate on Checkout.
- **Resend email (live on Render)** — verify / reset / order templates branded in `email.factory.ts`; `EMAIL_DEMO_MODE=false` + `RESEND_API_KEY`.
- **Sessions** — `deviceLabel` / `os` / `ip` on refresh tokens; Devices & sessions UI.
- **Rune XP** — 1 per ₹10 of goods (min 10, max 500, +25 bundle), unique ledger row per order; confirmation shows award. Account → Rune rewards (₹50 off / free shipping / early Drop Zone). Cancel before ship refunds and reverses that XP. `npm run seed` refuses Atlas unless `SEED_ALLOW_ATLAS=yes`.
- **UI polish** — SVG `AppIcon`, `CachedImage` error placeholder, Home YouTube `VideoBanner` autoplay retries, PDP confidence 2×2 + specs/reviews above carousels.
- **Character Vault v1** — Home teaser under Drop Zone → `CharacterVault` (react-native-filament orbit). Roster: Goku/Vegeta + Kid Levi (idle clip 8). Visit CTA → PLP `{name}'s Vault`. Animator gated by `enableIdleAnimation`; Heimdall `openCharacterVault` (`goku` / `vegeta` / `kid-levi`); flag `features.characterVault`. Merged to **`Nidavellir`** (via `todo` / `reviews`; originally `char_valut`).
- **All Reviews** — `ProductReviews` screen, review title + hosted avatar, `DELETE /reviews/:id` for the author, Render `tsc` param cast.
- **Visual search + For you** — `POST /products/visual-search` (vision → catalog), Home For you rail via `GET /products/for-you`; flags `visualSearch` / `personalizedHome`. Live Render chat model is text-only (`llama-3.3-70b-versatile`); camera search uses `OPENAI_VISION_MODEL`.
- **Idempotent checkout + reconcile** — `Idempotency-Key`, intent reuse, in-process + Order Details reconcile, 30m `payment_expired`.
- **Register resilience** — Resend verify-email failure does not 500 signup (`send_failed`).
- **Checkout UX** — Payment step summary (scroll products only if >3); Buy now silent cart add; Razorpay cancel message.
- **Atomic inventory** — reserve at order create; release on unpaid cancel/expire; no double-decrement on paid.
- **Privacy / Contact / Raise a query** — Privacy Policy; Contact sheet; Support 3-tab Sheets (Tickets / Commerce / Account App) + local query cards + Mark Resolved; Need Help from Login/Signup/Profile/Order Details/Returns/FAQ.
- **CI quality gates** — GitHub Actions on every PR and on push to `Nidavellir` or `uat`: lint, typecheck, workspace tests, production build (`.github/workflows/ci.yml`). Do not push those branches directly. Jest suite still a placeholder.
- **Abuse limits** — OTP/reset/verify-email send **5/min/IP** and a 60s per-phone/email cooldown. Login, auth, coupons, checkout, and visual search return `429` with `error.type`. AI chat is not limited. Razorpay webhook stays unlimited.
- **Query indexes** — orders `{ userId, createdAt }`; products `{ stock, reviewCount }` for best sellers. Local `npm run explain:queries --workspace apps/api` (refuses Atlas). Name search stays a regex scan.
- **Visual search evaluation** — local `npm run eval:visual-search --workspace apps/api` (refuses Atlas). Parse / no-key / fake-SKU checks fail closed. Photo hit rate is printed, not a CI gate. Baseline numbers need a seeded local Mongo.

### Phase 1: Architecture
- Full architecture plan (monorepo, bare React Native CLI, backend, shared contracts).
- MongoDB schema, auth flow, navigation flow, UI/UX flow, environment separation.
- Push notifications, OTA policy, compliance readiness, testing strategy.
- All required Phase 2 business decisions finalized.

### Phase 2: Project Setup
- npm monorepo with Turborepo (workspaces under `apps/*`, `packages/*`).
- Bare React Native mobile app with committed `ios/` + `android/`.
- Node.js/Express backend API.
- Shared package (`@nidavellir/shared`) for contracts/types/validation.
- TypeScript (strict), ESLint, Prettier configured across workspaces.

### Phase 3: Backend Foundation
- Express app with security middleware (helmet, cors, rate-limit, sanitize, compression).
- Health route, environment config, structured logging, error handler.
- Product model/service/controller/routes (list, detail, categories, featured, limited-drops).
- Cart quote service/controller/routes.
- Order model/service/controller/routes (create, list, getById).
- Payment provider abstraction (Razorpay + COD).
- Email provider abstraction (Resend).
- Seed script + workspace seed.

### Phase 4: Mobile Foundation
- Config layer for mock-to-API switching (`config/appConfig.ts`).
- Data source abstraction (`services/data/productRepository.ts`).
- Redux Toolkit store with cart, wishlist, recent, and auth slices.
- React Navigation (auth stack + bottom tabs + native stack) with fully typed routes.
- Theme tokens + shared UI components.

### Phase 5: Commerce Screens
- Home (Forge): brand mark, search, hero banners, live drop / daily sale window (09:00–16:00), video banner slot, circular category slider, deals grid, best-seller slider, **You may also like** 3×2 grid.
- Categories tab and dedicated Search screen.
- Product listing (PLP) with collection/category/franchise params; Sort & filter modal (options from `GET /products/filters`) on the normal list.
- Product detail (PDP): image pager, wishlist, share, price + MRP + % off, bank offers, sticky outline add-to-cart / buy now, similar/recent sliders, accordions, reviews teaser + **View all** → All Reviews, centered write-review modal (title, experience, stars), author can remove their review.
- Cart: My Cart header, deliver-to address card, line items with offer/MRP/price, in/out-of-stock chips, qty + wishlist + delete, sticky Your Total / Hit the Anvil bar.
- Checkout flow + order confirmation.
- Orders (Redux session list) + Profile / Edit profile (avatar, name, email, phone).

### Phase 6: Interactive & Innovative Features
- Animated hero carousel (Reanimated).
- Daily sale countdown (`useCountdown` + `lib/saleWindow.ts`).
- Rune XP loyalty gamification widget (Profile).
- "Forge Studio" customizer feature flag.
- Navigation: auth gate, then Forge / Categories / Cart / Account tabs.

### Phase 7: Developer Guide
- `DEVELOPER_GUIDE.md` created mapping every feature to its file location.
- Updated tracking docs (this file, TODO, README).
- Final typecheck passes for both mobile and API.

### Phase 8: Auth gate + shop UI polish
- Three full-screen onboarding slides (controller/headset imagery, overlay, dots, Skip, Login/Signup CTA).
- Login first, with link to Sign up; sign up fields + 4-digit OTP demo; auth session in Redux.
- Shop is unreachable until login/OTP succeeds; Account logout returns to onboarding.
- Light esports theme (not dark/neon).
- Cart layout aligned to address card + line-item + sticky total bar.

### Phase 9: Catalog, PDP, and Account polish
- Expanded mock catalog (~28 products, 6 franchises, richer specs, `you-may-also-like` tag).
- Home **You may also like** 3×2 grid + arrow to also-like PLP (`collection: 'also-like'`).
- PDP write-review is a centered modal (title / experience / stars); All Reviews screen from **View all**; authors can delete their own reviews.
- Orders list reads Redux `ordersSlice` (session-only until persist).
- **Edit profile** (name / email / phone) + editable avatar (library, camera, presets) via `react-native-image-picker`.
- Removed duplicate in-body titles when the nav header already names the screen.
- Monorepo hoist fix: `scripts/ensure-mobile-node-modules.js` restores RN symlinks for Android/Metro after npm installs.

## Next Step

Core app + hosted API on **`Nidavellir`** (PR #22 merged `todo`) are **demo-ready**: vault, All Reviews, visual search, For you, Anime tag, idempotent checkout, payment reconcile/30m expiry, resilient register, Buy now + Payment summary UX. CI runs lint, typecheck, tests, and production build on every pull request (PR #26).

Remaining backlog: **`TODO.md` Engineering portfolio roadmap (E1–E5) + Phases 10–13** (plan before implementing). Open from UAT testing, same on both hosts: address **Save** must ignore extra taps (one card per tap), and the first checkout address must use the Addresses form.

- **E1–E5** — production-craft scorecard (~6 done / ~7 partial / ~12 open). Next bet: server discount + order state machine + concurrency tests (CI is in place; the test step is still a no-op). See `TODO.md`.
- **10** (partial) — still open: Jest/Supertest, authz audit, monitoring, backups, … (CI gates shipped; money-path craft: idempotency / reconcile / atomic inventory — see `PROJECT_INSIGHTS.md` Craft patterns)
- **11** Customer operations & store (tracking, invoices, admin, legal, FCM, Play/TestFlight)
- **12** Discovery / retention + **upgrade shipped features**
- **13** Premium UX & release polish

Prefer shipping live API changes on branch **`todo`** (Render production). Keep `render.yaml` + dashboard branch aligned. UAT still needs a PR into **`uat`**.

## Approval Log

- Phase 1 architecture: **Approved**.
- Phase 2 project setup: **Complete**.
- Phase 3 backend foundation: **Complete**.
- Phase 4 mobile foundation: **Complete**.
- Phase 5 commerce screens: **Complete**.
- Phase 6 interactive features: **Complete**.
- Phase 7 developer guide: **Complete**.
- Phase 8 auth gate + shop UI polish: **Complete**.
- Phase 9 catalog / PDP / Account polish: **Complete**.
- Live API + Render hosting: **Complete** (Free tier; store deploy remaining).
- Resend verify + branded templates + session labels: **Complete**. Rune XP (1 per ₹10, rewards, refund before ship): **Complete**.
- Character Vault v1 (Filament lobby + Heimdall navigate): **Complete**.
- PDP All Reviews + author delete + hosted review avatar: **Complete**.
- Visual search + For you Home rail: **Complete**.
- Anime `tag` facet + Render on **`Nidavellir`**: **Complete**.
- Product variants (size/color + per-variant stock): **Local-complete** on branch `variants` (pushed; PLP filters upgrade 1 merged in). Cart → COD order with `variantId` verified on `nidavellir_dev` (422 without size; stock decrements per size). **Open:** PR into `uat` + `migrate:product-variants` on `nidavellir_uat`. Production/`Nidavellir` promote after UAT sign-off.
- Idempotent checkout + payment reconcile + register/Buy now/Payment summary UX: **Complete** (merged via PR #22).
- Atomic inventory (reserve / release / no oversell): **Complete**.
- Privacy Policy + Contact + Raise a query (3-tab Sheets + local status): **Complete**.
- Engineering portfolio roadmap (E1–E5): **Partial** — atomic inventory + idempotent pay/webhooks + CI quality gates + abuse limits + query indexes + XP ledger and rewards **Complete**; public-coupon server discount / state machine / Jest / outbox / RAG eval and visual-search photo baseline **Open** (see `TODO.md` scorecard).
- Phase 10 reliability & security: **Partial** — money-path + inventory hardening **Complete**; privacy policy in-app **Complete**; CI gates **Complete** (PR #26); rate limits **Complete** (authz still open); Jest/account deletion/monitoring still open (see `TODO.md`).
- Phase 11 customer ops & store: **Partial** — Sheets support intake **Complete**; tracking/invoices/admin/FCM/store builds still open (see `TODO.md`).
- Phase 12 discovery / upgrades: **Partial** — Rune rewards and refund-before-ship **Complete**; **PLP filters upgrade 1** **Complete** (on `variants` with product variants; size stays on PDP, not a list filter); product variants **Local-complete** (UAT PR/migrate still open); the rest of the phase is still open (see `TODO.md`).
- Phase 13 premium UX & release polish: Not started (see `TODO.md`).
