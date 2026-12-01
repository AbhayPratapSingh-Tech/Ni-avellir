# Changelog

All notable changes to this project will be documented here.

## Unreleased

### Product variants (UAT first)

- Apparel (and apparel-like limited drops) expose size variants `S / M / L / XL` with per-variant stock. PDP chips pick a size before add-to-cart / Buy now; cart lines are `productId + variantId`; checkout and atomic inventory reserve/release the selected size. Non-apparel products keep product-level stock.
- Cart `PATCH/DELETE /items` accept body `{ productId, variantId?, quantity? }` (legacy path `/:productId` still works without a variant).
- Mock catalog + seed write `variants`. UAT in-place migrate: `npm run migrate:product-variants --workspace apps/api` (refuses any DB other than `nidavellir_uat` unless `MIGRATE_ALLOW_PRODUCTION=yes` after a later `Nidavellir` promote). Prefer migrate over seed on UAT so themed anime names/art stay.
- **Local verified** on `nidavellir_dev`: apparel ATC/order without `variantId` → `422`; with size → cart line + COD `201` (line snapshot includes `variantId` / size); variant stock and top-level `product.stock` both decrement.
- **UAT:** PR #37 (`variants` → `uat`) merged with PLP filters. `migrate:product-variants` applied on `nidavellir_uat` (36 updated, themed names/art kept). Migrate script reads `apps/api/.env.development` correctly (same `apiRoot` path as theme-uat). Production Atlas still untouched until a later `Nidavellir` promote + production migrate.

### PLP filters upgrade 1

- Normal product list uses a **Filters** button that opens a premium bottom sheet (header badge, dual-range price slider, franchise See All, sticky Clear All / Show Results). Option lists come from `GET /products/filters` (catalog min/max, franchises, ratings, sorts). If that route is not deployed yet, the app assembles the same options from categories / franchises / price-sorted product queries so the slider still works. Applied query uses `minPrice` / `maxPrice` / `franchise` / `minRating` / `inStockOnly` on `GET /products` (and the mock catalog). Category chips stay visible with a franchise filter. Curated rails ignore the controls. Floating cart button removed from PLP and Search. Size is not a list filter yet.
- Merged into branch **`variants`** with product variants; both landed on `uat` via PR #37.

### Render production branch is `todo`

- `render.yaml` and live docs track Render production (`nidavellir-api`) on branch **`todo`**. Pushing `todo` updates production only; UAT still deploys from **`uat`**.

### UAT catalog is anime-only

- `nidavellir_uat` products are spread across many top anime (not one series). Each product keeps its category and uses that series’ own cover. Prices, stock, and product ids are unchanged. The live database was not modified. `npm run theme:uat-catalog --workspace apps/api` is safe to repeat; `npm run seed` against UAT replaces this set with the shared demo catalog.

### Android debug build memory

- Gradle heap is 4096m, and Jetifier skips `react-android` and `hermes-android`, so `npm run android` does not die with Java heap space while converting those AARs.

### Profile photo menu stays inside the dialog

- Choose avatar, Camera, and Photo library are rows inside the white card. Right-aligned uppercase labels were drawing below the card on Android.

### Login OTP stays on the verify screen

- With `SMS_DEMO_MODE=true`, the code from **Send OTP** is passed into the verify screen and shown as the development code. The verify screen no longer asks for a second code immediately, which was hitting the 60-second resend limit and hiding the first code.

### UAT and production switch

- The phone chooses `production`, `uat`, or `local` with `appEnvironment` in `appConfig.ts`. The committed default is `production`. `apiBaseUrl` follows that word. Reload the app after changing it. Account shows Production, UAT, or Local. Store builds stay `production`. Sign-in and the guest cart are stored separately for each environment, so a production login is not sent to UAT. A hosted request that gets no HTTP response says “Cannot reach the shop right now. Try again in a moment.” Local still says to start `npm run dev:api`.
- UAT is Render service `nidavellir-api-uat` on branch `uat` (`https://nidavellir-api-uat.onrender.com`, Atlas database `nidavellir_uat`). It mounts the same routes as production. Resend, Razorpay Test keys, and `OPENAI_*` are copied from production. The UAT Razorpay Test webhook is `https://nidavellir-api-uat.onrender.com/api/v1/payments/razorpay/webhook` with its own secret. Database URI, JWT secrets, API host, and that webhook secret stay different from production.

### UAT branch is protected like production

- Do not push `uat` or `Nidavellir` directly. Land changes with a pull request from a working branch. CI also runs when a commit reaches `uat` (`.github/workflows/ci.yml`). The agent rule is `.cursor/rules/nidavellir-protected-branches.mdc`. GitHub will still accept a direct push until the repo owner (`AbhayPratapSingh-Tech`) turns on a ruleset for both branch names; the login on this machine is not an admin of the repo.

### Docs stay current when a task finishes

- A finished feature, fix, or task that changes behavior, an API, payments, Rune XP, navigation, or a TODO row updates the matching markdown in that same turn (`CHANGELOG.md`, `PROJECT_INSIGHTS.md`, `AI_AGENT_GUIDE.md`, `TODO.md`, `PROJECT_PROGRESS.md`, `README.md`, `DEVELOPER_GUIDE.md` as applicable). Questions, commit lines, typos, renames, and reverted experiments do not. Rule: `.cursor/rules/nidavellir-docs-on-finish.mdc`.

### Rune rewards and refund reversal

- Account → **Rune rewards**. 100 XP buys a one-use ₹50 coupon (orders of ₹499+), 250 XP buys one free-shipping credit, 1000 XP shows the rest of the Drop Zone pool for 7 days. Each spend is one `REDEEM` ledger row. The same idempotency key does not spend twice. Checkout ignores a larger client discount on that coupon, and the code cannot be used again.
- Cancelling a paid order before it ships refunds Razorpay (demo payments do not call Razorpay), restores stock, and removes that order’s Rune XP once. Cash on delivery is cancelled before dispatch and the XP is removed. Asking for a return does not refund or reverse XP.

### Seed guard and Rune XP ledger

- `npm run seed` and `npm run seed:ops` refuse an Atlas URI before deleting rows. Override only with `SEED_ALLOW_ATLAS=yes`.
- Rune XP is 1 per ₹10 of merchandise (minimum 10, maximum 500, +25 for a bundle). Each order inserts one unique `ORDER_EARN` ledger row. Profile sums the ledger.

### CI quality gates

- GitHub Actions workflow `.github/workflows/ci.yml` runs on every pull request and on push to `Nidavellir` or `uat`: `npm ci`, lint, typecheck, workspace tests, and production build (`ubuntu-latest`, Node from `.nvmrc`).
- Root `lint` script. ESLint parses TypeScript/JSX via `@typescript-eslint/parser` (value+type aliases such as `ProductType` stay allowed; React Native `__DEV__` is a known global).
- Workspace `test` scripts are still placeholders that exit 0. Jest/Supertest/RNTL remain open. Native APK/IPA builds are not part of this job.
- Catalogued under Craft patterns in `PROJECT_INSIGHTS.md`.

### Visual search evaluation

- `npm run eval:visual-search --workspace apps/api` scores seeded Kengan photos against catalog slugs and checks that a missing key or a fake SKU cannot invent a product. Hit rate is printed. Local Mongo only (refuses Atlas). Not a CI gate. Prompt and name search are unchanged.
- Live Render chat stays on `llama-3.3-70b-versatile`. Camera search uses `OPENAI_VISION_MODEL` (`meta-llama/llama-4-scout-17b-16e-instruct`) because that chat model cannot see images.

### Abuse limits and query indexes

- OTP, password-reset, and verify-email sends: **5/minute/IP**, plus a 60-second cooldown per phone or email before a new code replaces the old one. Login, register/verify, coupons, checkout, and visual search keep their own IP buckets. A blocked call is `429` with `{ error: { type, message } }` (for example `otp_limit_per_minute_reached`). AI chat is not rate limited. The Razorpay webhook stays unlimited.
- Orders index `{ userId, createdAt }`; products `{ stock, reviewCount }` for best sellers. `npm run explain:queries --workspace apps/api` prints local `executionStats` and refuses an Atlas URI. Name search stays a regex scan.
- Catalogued under Craft patterns in `PROJECT_INSIGHTS.md`.

### Privacy, Contact, Raise a query → Google Sheets

- In-app **Privacy Policy** (`PrivacyPolicy`) documents collection, retention, deletion (IP, avatars, visual search, sessions, payments).
- **Contact** page: company card + message form → `appConfig.contactFormWebhookUrl` (sheet tab `Contact Nidavellir`).
- **Help & queries:** `Support` lists local query cards; `RaiseQuery` (Bhima-style categories + calendar date fields) POSTs to Apps Script; `SupportQueryDetail` + **Mark Resolved** syncs Sheet Status. List/status live in AsyncStorage (`supportQueryStore`); CaseNumber is shared with Sheets.
- **Support spreadsheet (3 tabs):** `Support Tickets` (core row: Timestamp…Comments, Status, CaseNumber, Source) + `Support Commerce` (order/payment/delivery/return/refund extras by CaseNumber) + `Support Account App` (login/device/coupon extras). Comments = user text only (extras never stuffed into Comments). Script: `apps/api/docs/support-nidavellir-apps-script.js`. Deploy: Execute as Me, Anyone; paste `/exec` into `supportFormWebhookUrl`.
- Entry points: drawer, Profile (Need Help / Contact / Privacy), Login & Signup Need Help → `RaiseQuery` (`Account / Login`), Returns, Order Details, FAQ. Auth + Shop stacks both register help screens.

### Docs — Craft patterns section

- `PROJECT_INSIGHTS.md`: standing **Craft patterns — skills worth knowing** (atomic inventory, idempotent checkout, reconcile, critical money paths, register email resilience, webhook idempotency, CI quality gates, abuse limits, query indexes, visual search evaluation). Future production-craft work appends here; no git/PR badges on entries.
- `AI_AGENT_GUIDE.md`: checklist F reminds agents to add matching craft entries.

### Atomic inventory

- Reserve stock at `POST /orders` with conditional `findOneAndUpdate` (prevents last-unit oversell under concurrent checkouts).
- Paid path no longer decrements stock again; unpaid cancel / `payment_expired` releases held stock once.
- Helpers: `apps/api/src/modules/orders/inventory.ts`.
- Catalogued under Craft patterns in `PROJECT_INSIGHTS.md` (live concurrent smoke: hold / one-winner / cancel restore / idempotent replay).

### Docs sync after `todo` → `Nidavellir` (PR #22)

- Status docs (`TODO`, `PROJECT_PROGRESS`, `README`, `ROADMAP`, `PROJECT_INSIGHTS`, `AI_AGENT_GUIDE`) aligned with merged production branch **`Nidavellir`**.

### Register + Buy now + Payment summary

- `POST /auth/register` still returns 201 with tokens if verify-email (Resend) fails after user create; `emailVerification: { sent: false, reason: 'send_failed' }`.
- PDP **Buy now** awaits add-to-cart without the “Struck the cart” toast (Add to cart keeps the toast); abandoned checkout still leaves the item in cart.
- Checkout **Payment** step: Payment summary (images + totals) above methods; only product cards scroll when **>3**; outer page does not scroll on that step.
- Native Razorpay cancel body: “You have cancelled the Payment” (not `undefined (BAD_REQUEST_ERROR)`).

### Idempotent checkout + payment reconciliation

- `POST /orders` accepts `Idempotency-Key` (header or body); unique sparse `idempotencyKey`; retries return the same order (`replayed: true`).
- Payment intents reuse an open Razorpay/Payment row per order; confirm/webhook atomically claim Payment + Order and set `runeXpAwarded` once.
- In-process reconciler (default every 5 min while awake) + Order Details reconcile: capture → paid; unpaid after **30 min** → `cancelled` / `payment_expired`. Env: `PENDING_PAYMENT_EXPIRE_MINUTES`, `PAYMENT_RECONCILE_INTERVAL_MS`.
- Mobile Checkout sends idempotency key and blocks double place-order while submitting/paying.

### Deploy + Anime facet

- Render production branch is **`Nidavellir`** (`render.yaml` + dashboard). Smoke: `/health` OK; `GET /products?tag=anime` returns tagged catalog.
- Home / Categories / drawer **Anime** uses `tag=anime` (not `q=anime` name search). Product type enum unchanged (apparel / collectibles / desk-gear / limited-drops).

### Visual search + For you

- `POST /api/v1/products/visual-search` — multipart image (memory only, rate-limited) → vision LLM keywords → `ProductService.list`. Empty / `vision_unavailable` when AI key missing. Optional `OPENAI_VISION_MODEL`.
- Mobile Search + Home camera control (`features.visualSearch`); gallery/camera → FormData; mock mode toasts that live API is required. Android: request CAMERA before launch + toast on NativeEventEmitter failures.
- `GET /api/v1/products/for-you?recentIds=` (optional JWT) ranks from recent views + wishlist + orders; pads with bestsellers.
- Home **For you** rail + View all PLP (`features.personalizedHome`). Existing Home shelves unchanged.

### PDP All Reviews

- All Reviews screen (`ProductReviews`) from PDP **View all**; write-review is a centered modal (title, body, stars, optional image) not a bottom sheet.
- Review `title` / `avatarUrl` on API; authors can delete their own reviews (`DELETE /reviews/:id`). Submit uploads a local profile photo so other users can see it.
- PDP **Add to cart** is an outline button; **Buy now** stays solid.
- Render `tsc`: cast `request.params.id` on review delete.
- Review photo shows on the list row; gallery picks stay on-device unless the URL is already `http(s)`.
- Repo hygiene: npm (not pnpm) install docs, one Prettier + ESLint 8 config; Render blueprint now `branch: Nidavellir`.

### Character Vault (v1)

- Mobile: Home teaser under Drop Zone → `CharacterVault` (react-native-filament orbit lobby). Roster: Goku/Vegeta (`Dragon Ball`, no clips) + Kid Levi (`Attack on Titan`, idle clip **8**). Visit CTA → Products PLP `{name}'s Vault`.
- Animator gated by `enableIdleAnimation` (0-clip GLBs must not mount Animator). Loader held ~1.2s after decode for IBL/first draw; CTA outline with press/hover fill; GLB warm via `preloadVaultModels`.
- Heimdall: `openCharacterVault` (`goku` / `vegeta` / `kid-levi`) + AI `navigate` → opens vault. Flag `appConfig.features.characterVault`. Metro `assetExts: glb`. New Arch stays off.
- Docs: `TODO`, `PROJECT_PROGRESS`, `PROJECT_INSIGHTS`, `AI_AGENT_GUIDE`, `DEVELOPER_GUIDE`, `assets/characters/README.md`.

### AI Merch Assistant

- API: `POST /api/v1/ai/chat` with tool runners over products/cart/wishlist/orders + FAQ/returns/shipping knowledge; Groq/OpenAI via `OPENAI_*` env, stub without key.
- Mobile: Ask Niðavellir hub/chat (Curio-style), product cards in thread, Home **AI** chip + Account entry; Search + chat mic (`@react-native-voice/voice`, `react-native-tts`).
- Flags: `appConfig.features.aiAssistant` / `voiceInput`. Contract: `apps/api/src/modules/ai/AI_BACKEND_CONTRACT.md`.

### Sessions, Resend, Rune XP, icons, video

- Session labels: mobile sends `deviceId` / `deviceLabel` / `os`; API stores client IP; Devices & sessions UI.
- Resend live on Render (`EMAIL_DEMO_MODE=false`); branded verify / reset / order HTML in `email.factory.ts`; `npm run test:email`.
- Rune XP: **100** per order, **500** for bundle orders (2+ same `bundleTag`); confirmation shows award.
- SVG `AppIcon` (PDP confidence + Account); `CachedImage` placeholder/`onError`; Home `VideoBanner` autoplay retries.
- Anime bundles + checkout serviceability already shipped; docs synced (`TODO`, `PROJECT_PROGRESS`, `PROJECT_INSIGHTS`, `AI_AGENT_GUIDE`, `DEVELOPER_GUIDE`, `README`).

### Live Render API + Postman docs + keep-alive

- Hosted API on Render Free (`https://ni-avellir.onrender.com`); mobile `apiBaseUrl` points at live `/api/v1`.
- Silent `/health` wake on bootstrap + 20-minute foreground keep-alive (`wakeApiServer.ts`).
- Added `API_DETAILS.live.example.md` (Postman/cURL templates) and `generate-api-details-local.py --live`.
- `render.yaml` + `build:api` / `start:api` so deploys run Express (not Metro).
- Docs status updated: README, TODO, PROJECT_PROGRESS, DEVELOPER_GUIDE, AI_AGENT_GUIDE, PROJECT_INSIGHTS.

### Catalog, PDP, and Account polish

- Expanded shared mock catalog (~28 products, 6 franchises, `you-may-also-like` tag, richer specs).
- Added Home **You may also like** 3×2 grid and `collection: 'also-like'` PLP.
- PDP write-review started as a bottom-sheet (superseded by the centered All Reviews modal above).
- Added Edit profile (name / email / phone) and editable avatar (`react-native-image-picker` + presets).
- Orders list backed by Redux `ordersSlice` for the session.
- Removed duplicate screen titles when the stack header already shows the name.
- Fixed monorepo Android/Metro breakage after hoist: `apps/mobile/scripts/ensure-mobile-node-modules.js` (runs on postinstall / preandroid).

### Auth gate + shop UI polish

- Added 3-slide onboarding, login-first auth, signup, and demo OTP before the shop opens.
- Restyled Home (Forge), Categories, Search, PDP extras, and Cart (address card, stock chips, wishlist/delete, Hit the Anvil bar).
- Switched the shop to a light esports theme (mist / ink / cobalt).
- Daily sale window is local 09:00–16:00 with countdown / “Sale soon”.
- Documented Phase 8 in `PROJECT_PROGRESS.md`, `TODO.md`, `README.md`, and `DEVELOPER_GUIDE.md`.

### Earlier planning

- Added Phase 1 architecture plan.
- Added project guidance for future AI assistants.
- Added initial TODO and progress tracking documents.
- Revised the architecture to use bare React Native Community CLI instead of Expo.
- Renamed `Project Insights.md` to `PROJECT_INSIGHTS.md`.
- Added native `ios/` and `android/` as first-class committed project directories in the architecture.
- Added strict `.tsx`/`.ts` file convention and documented required JavaScript tooling exceptions.
- Added push notification architecture with FCM/APNs.
- Added OTA update policy noting App Center CodePush retirement and no OTA dependency for MVP.
- Added environment separation requirements for dev, staging, and production.
- Selected Turborepo for monorepo task orchestration.
- Removed `xss-clean` from the dependency plan and flagged maintained sanitization evaluation for Phase 4.
- Corrected testing coverage targets to 80-90% overall with near-100% for critical money/security logic.
- Added monorepo root config entries to the architecture tree: `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.gitignore`, and `.husky/`.
- Added shared package identity and workspace consumption guidance for `@nidavellir/shared`.
- Reflected API environment templates and mobile native dev/staging/production config locations in the architecture tree.
- Added `.gitignore` to protect generated, secret, editor, and local-only files while keeping native source committed.
- Hardened `.gitignore` to block signing credentials, provisioning profiles, Fastlane output, APK, AAB, and IPA artifacts.
- Removed redundant native build-output ignore entries now covered by broad patterns.
- Added a local-only command reference file ignored by git.
- Clarified backend test location strategy in `TESTING.md`.
