# TRAMA Backend Memory

> Persistent architecture & security engineering memory for the **TRAMA** Express.js + PostgreSQL backend.
> **Protocol:** Read before modifying `backend/`. Update after every completed phase, route addition, schema migration, or security decision.

---

## 1. Core Architectural Decisions
- **Runtime & Framework:** Node.js (ESM) + Express.js.
- **Database:** PostgreSQL via Prisma ORM (`backend/prisma/schema.prisma`).
- **Priority Law:** **Security > Performance** at every decision boundary.
- **Email Provider:** **Resend** (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`) for Admin 2FA OTP emails and Admin Security Lockout Alert emails (with explicit dev-only terminal OTP preview when `NODE_ENV=development` and `RESEND_API_KEY` is unset).
- **Captcha Strategy (Dual-Mode Security-First):**
  - Supports **Cloudflare Turnstile** (`CAPTCHA_PROVIDER=turnstile`) with strict server-side `siteverify` (`success === true`, `action === 'admin_login'`, hostname allowlist, 10s timeout, fail-closed).
  - Includes **Self-Hosted Cryptographic SVG Captcha** (`CAPTCHA_PROVIDER=self_hosted`, default for immediate local/portfolio operation) with server-signed HMAC-SHA256 challenge, bound to `deviceHash`, 3-minute TTL, single-use nonce consumption (anti-replay), and minimum human solve dwell time.
  - Also supports `CAPTCHA_PROVIDER=both` for maximum hardening.

---

## 2. Phase 1 & Phase 2 Scope — Admin Auth, Multi-Layer Defense & Live Commerce APIs (Active)

### Active Routes (`src/routes/`)
| Route File | Mount Path | Endpoints & Security Middleware |
| :--- | :--- | :--- |
| `src/routes/auth.routes.js` | `/api/v1/auth` | `GET /captcha`, `POST /login`, `POST /verify-otp`, `POST /resend-otp`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me` *(Ban + Anti-Spam + Device + Captcha + 2FA)* |
| `src/routes/security.routes.js` | `/api/v1/security` | `GET /bans`, `POST /bans/:id/revoke`, `GET /audit-logs`, `GET /telemetry` *(Ban + Anti-Spam + Device + Admin Session)* |
| `src/routes/products.routes.js` | `/api/v1/products` | Public `GET /`, `GET /featured` *(max 4: Admin-pinned + Auto Latest-4 fallback)*, `GET /:id` *(Ban + Anti-Spam)*; Admin `POST /`, `PUT /featured` *(atomic 0..4 homepage curation)*, `PATCH /:id`, `PATCH /:id/variants`, `DELETE /:id` *(Ban + Anti-Spam + Device + Admin Session + Zod)* |
| `src/routes/orders.routes.js` | `/api/v1/orders` | Guest `POST /` *(Ban + Checkout Anti-Spam + Honeypot + Device + Atomic Server Pricing/Stock)*; Admin `GET /`, `POST /:id/accept`, `PATCH /:id/status`, `DELETE /:id` |
| `src/routes/analytics.routes.js` | `/api/v1/analytics` | Admin `GET /overview?days=30` *(KPIs, 7-bucket timeline, status breakdown, top products, security summary)* |
| `src/routes/coupons.routes.js` | `/api/v1/coupons` | Guest `POST /validate` *(Ban + Coupon Brute-Force Anti-Spam)*; Admin `GET /`, `PATCH /:code/toggle` |
| `src/routes/uploads.routes.js` | `/api/v1/uploads` | Admin `POST /product-image` *(5MB raw binary JPEG/PNG/WebP magic-byte verified — blocks SVG/XSS)*; Public `GET /:filename` *(Ban + Anti-Spam + UUID regex)* |
| `src/routes/reviews.routes.js` | `/api/v1/reviews` | Public `GET /featured` *(max 3 Admin-curated)*; Guest `POST /` *(Ban + Review Anti-Spam + Honeypot + Device + Zod)*; Admin `GET /`, `PUT /featured` *(atomic 0..3 slot curation)*, `DELETE /:id` |

### Defense-in-Depth Pipeline on `/api/v1/auth/login`
1. **Security Headers & Strict CORS (`securityHeaders.middleware.js`):** Helmet (CSP, HSTS, X-Content-Type-Options, Frameguard), strict `CORS_ORIGINS` allowlist with credentials, `16kb` JSON body cap, `X-Request-Id`.
2. **CSRF Origin + Custom Header Guard (`csrfGuard.middleware.js`):** Requires trusted `Origin`/`Referer` + `X-Requested-With: TRAMA-Studio` on all mutating endpoints.
3. **Device Identity & Server Fingerprint (`deviceGuard.middleware.js`):** Reads stateless client `X-Device-Id` (never stored in browser storage), validates format, computes `HMAC-SHA256(DEVICE_HMAC_SECRET, rawDeviceId)` + independent server-side `networkHash` (IP + UA/Client-Hints).
4. **Progressive Ban Guard (`banGuard.middleware.js`):** Checks PostgreSQL `SecurityBan` (plus short TTL cache) for active bans on `deviceHash`, `networkHash`, or `accountKey` BEFORE any further work. Fails closed on DB error.
5. **Intelligent Anti-Spam / Anti-DDoS Engine (`antiSpamGuard.middleware.js`):** Scores behavioral & network signals (burst velocity, honeypot field, missing browser Client-Hints/Origin, sub-human dwell time, rapid invalid attempts, cross-identity flood). Differentiates accidental human retries (soft warning/throttle) from automated attacks (immediate escalation to `BanService`!).
6. **Layer 1 Captcha Guard (`captchaGuard.middleware.js`):** Validates Turnstile and/or single-use HMAC SVG Captcha BEFORE touching Admin credentials.
7. **Admin `.env` Auth + 2FA OTP (`adminAuth.service.js` + `otp.service.js` + `mailer.service.js`):**
   - Compares email & scrypt password hash strictly against `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`) using `crypto.timingSafeEqual`.
   - Creates `AuthChallenge` (5-min TTL, max 4 OTP attempts, bound to `deviceHash` + `networkHash`), emails 6-digit CSPRNG OTP via Resend.
   - Upon OTP verification, issues `HttpOnly`, `Secure` (in prod), `SameSite=Strict` Access & Refresh cookies backed by revocable PostgreSQL `AdminSession` bound to `deviceHash`.

### Progressive Dual-Scope Ban Tiers (`security.config.js` & `ban.service.js`)
- **Attacker `DEVICE` + `NETWORK` Bans (`SEVERE` — spam, DDoS, honeypot, tampering, OTP brute-force, token replay):**
  - **Strike 1:** `10 minutes` · **Strike 2:** `20 minutes` · **Strike 3:** `30 minutes` · **Strike 4+:** `PERMANENT`
  - **NEVER targets global Admin `ACCOUNT`** (prevents unauthenticated Admin Self-DoS lockout!).
- **Temporary `ACCOUNT` Cooldown (`NORMAL` — repeated wrong login credentials only):**
  - `10m -> 20m -> 30m` (capped at `30m`, **NEVER PERMANENT**).
  - Authenticated Admin sessions (`/auth/me`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/api/v1/security/*`) use `includeAccountScope: false` so an authenticated Admin is never locked out of ban management.

---

## 3. PostgreSQL Schema (`prisma/schema.prisma`)
- **`SecurityBan`:** Stores progressive ban records keyed ONLY by encrypted/hashed identifiers (`targetType`: `ACCOUNT | DEVICE | NETWORK`, `targetHash` = HMAC-SHA256 blind hash, `strikeCount`, `severity`, `expiresAt`, `isPermanent`, `revokedAt`, `reason`, `lastSignals`). **Zero raw Device IDs or Admin credentials.**
- **`AuthChallenge`:** Pending Step-2 2FA email OTP challenges (`challengeId`, `otpHash`, `deviceHash`, `networkHash`, `attempts`, `maxAttempts`, `expiresAt`, `consumedAt`, `resendCount`, `lastResendAt`).
- **`AdminSession`:** Active revocable Admin sessions (`refreshTokenHash`, `deviceHash`, `networkHash`, `expiresAt`, `revokedAt`, `lastSeenAt`).
- **`SecurityAuditLog`:** Immutable security event trail (`eventType`, `severity`, `actorHash`, `deviceHash`, `networkHash`, `requestId`, `metadata`, `createdAt`).
- **`Product`, `ProductImage` & `ProductVariant`:** Catalog pieces (`priceCents` integer cents, `badge`, `note`), unlimited color-linked gallery photos (`ProductImage`: `url`, `color`, `colorHex`, `sortOrder`, cascade delete), and color/size variants (`sku`, `stock`, `colorHex`, unique `[productId, color, size]`). **Zero fake/demo data is auto-seeded** — DB starts clean until Admin adds real products.
- **`Order` & `OrderItem`:** Guest checkout orders (`orderNumber`, `customerName`, `customerEmail`, `customerPhone`, `shippingAddress`, `shippingCity`, `deliveryNotes`, `paymentMethod`, `status`: `PENDING|CONFIRMED|SHIPPED|DELIVERED|CANCELLED`, integer cents totals) with immutable `OrderItem` snapshots (`productName`, `unitPriceCents`, `lineTotalCents`).
- **`Coupon`:** Promo codes (`code`, `discountPercent`, `isActive`, seeded with `ATELIER10`).
- **`Review`:** Customer reviews (`customerName`, `customerLocation`, `productName`, `rating` 1..5, `comment`, `isFeatured`, `featuredOrder` 1..3, hashed `deviceHash`/`networkHash` only). Public storefront reads strictly the up to 3 Admin-chosen featured reviews.

---

## 4. Dedicated Security Agents, Skills & Memory Registry
- **`trama-security`** — Spec: `.agents/agents/trama-security-agent.md` | Skill: `.agents/skills/trama-security-agent/SKILL.md` | Memory: `backend/memory/security-agent.memory.md`
- **`trama-spam`** — Spec: `.agents/agents/trama-spam-agent.md` | Skill: `.agents/skills/trama-spam-agent/SKILL.md` | Memory: `backend/memory/spam-agent.memory.md`
- **`trama-ban`** — Spec: `.agents/agents/trama-ban-agent.md` | Skill: `.agents/skills/trama-ban-agent/SKILL.md` | Memory: `backend/memory/ban-agent.memory.md`
- **`trama-auth`** — Spec: `.agents/agents/trama-auth-agent.md`

---

## 5. Changelog & Solved Pitfalls
- **2026-12-29 — Phase 1 Foundation Designed & Implemented:**
  - Created 4 dedicated Backend Security Agents + `backend/AGENTS.md` + `backend/MEMORY.md`.
  - Built Express.js + PostgreSQL (Prisma) Phase 1 Auth & Multi-Layer Defense backend + Frontend stateless `generateDeviceId()` & TRAMA Admin Login/2FA UI.
  - Note: On Windows with Node v24, `npm install` and `prisma generate` may require `$env:NODE_OPTIONS='--use-system-ca'` for TLS verification against the Windows system root store.
  - Resolved `dotenv` path explicitly relative to `src/config/env.js` (`../../.env`) so `backend/.env` loads reliably regardless of current working directory.
  - Added `backend/docker-compose.yml` for one-command local PostgreSQL 16 (`docker compose up -d`), bound strictly to `127.0.0.1:5432`.
  - Windows Docker Desktop IPv6 Pitfall: `::1:5432` times out on Prisma's Rust engine when using `localhost`; always use `127.0.0.1:5432` in local `DATABASE_URL`.
  - Zero-Oracle Uniform Auth Errors: `/api/v1/auth/login` and `/api/v1/auth/verify-otp` return identical generic `401` messages without field details across validation, Captcha, credential, and OTP failures (exact causes stay strictly inside `SecurityAuditLog`).
  - Windows Node v24 Outbound HTTPS TLS: `nodemon.json` and `package.json` run `node --use-system-ca src/server.js` so outbound HTTPS calls to Cloudflare Turnstile Siteverify and Resend API verify cleanly against Windows OS root certificates.
  - Resend Sender: Configured via `RESEND_FROM_EMAIL` in `backend/.env` using a Resend-verified custom domain (or `onboarding@resend.dev` for sandbox testing).
- **2026-12-30 — Red-Team Security Audit & Hardening Pass (All 4 Security Agents):**
  - **Eliminated Permanent Admin Self-DoS Lockout (`trama-ban` + `trama-spam`):** `ACCOUNT` scope can NEVER become permanent (`allowPermanentAccountBan: false`, capped at 30m temporary cooldown). All `SEVERE` spam/DDoS/tampering/OTP/replay bans target attacker `DEVICE` + `NETWORK` ONLY (`accountHash: null`). Authenticated Admin routes (`/me`, `/refresh`, `/logout`, `/logout-all`, `/security/*`) enforce `banGuard({ includeAccountScope: false })` + `antiSpamGuard`. `revokeBan` resets `strikeCount: 0` & `isPermanent: false`.
  - **Smarter Human-Safe Anti-Spam (`trama-spam`):** Clean browser profile gets polite `429` soft-throttle up to `14 req/10s` (`35/60s`) with ZERO bans; fast human autofill (`450–899ms`) gets only mild `+15` (never falsely banned), while bots (`<450ms`, honeypot, automated UA, missing Device ID, rotation spray) escalate immediately to `DEVICE + NETWORK` ban.
  - **Closed Concurrency & Crypto Gaps (`trama-auth` + `trama-security`):** Atomic `updateMany` for OTP consumption/increment & Refresh Token compare-and-swap rotation; `P2002`-safe ban upsert; `/resend-otp` preserves cumulative `attempts` & uses zero-oracle validation; pinned `HS256` on JWT sign/verify; differentiated clean logout stale-tab refresh (`401 SESSION_REVOKED`, no false ban) from real token replay; added `POST /api/v1/auth/logout-all`; upgraded self-hosted SVG captcha to distorted vector `<path>` glyphs (zero plaintext `<text>`); production `env.js` blocks `self_hosted`-only captcha and defaults `TRUST_PROXY=0`; added `scrypt` concurrency cap (`MAX_CONCURRENT_SCRYPT=4`), Slowloris HTTP timeouts, email HTML escaping, pattern-based log redaction, stable `deviceId.js` (`trama-fp-v2` without `devicePixelRatio` + Canvas randomization detection), silent access-token refresh in `AdminDashboardPage.jsx`, and `frontend/vercel.json` security headers.
  - Automated security test suite expanded to **9 / 9 passing** (covering full Phase 1 Auth + Phase 2 Products/Orders/Analytics/Coupons/Uploads + Magic-Byte Upload Defense + Checkout Honeypot Ban).
- **2026-12-30 — Phase 2 Live Commerce APIs & Admin Dashboard Integration:**
  - Added Prisma models (`Product`, `ProductVariant`, `Order`, `OrderItem`, `Coupon`), automatic idempotent catalog/coupon seed (`src/database/seed.js`), and route-specific anti-spam profiles (`auth`, `checkout`, `coupon`, `default`).
  - Built 5 fully middleware-guarded route modules (`products`, `orders`, `analytics`, `coupons`, `uploads`) with atomic PostgreSQL stock deduction (`WHERE stock >= qty`), 100% server-side pricing/coupons, Order Accept (`CONFIRMED`) & Delete (restoring stock on `PENDING`), and magic-byte verified image upload (JPEG/PNG/WebP only; blocks SVG/XSS).
- **2026-12-30 — Customer Reviews & Admin 3-Slot Showcase Curation:**
  - Added `Review` Prisma model (`reviews` table), `review` anti-spam profile (`reviewSoftLimitPer10s: 2`, `reviewFloodPer10s: 5`, `reviewFloodPer60s: 10`), `review.validator.js`, `review.service.js`, `reviews.controller.js`, and `reviews.routes.js` mounted at `/api/v1/reviews`.
  - Enforced strict max-3 featured limit atomically via `PUT /api/v1/reviews/featured`, zero raw Device ID storage, zero hash leakage on public responses, and audit logging (`REVIEW_SUBMITTED`, `ADMIN_REVIEWS_FEATURED_UPDATED`, `ADMIN_REVIEW_DELETED`).
  - Added opt-in `PORTFOLIO_DEMO_OTP_PREVIEW` env flag (default `false`; strictly omitted unless `'true'`) so portfolio reviewers can complete real Step-2 PostgreSQL 2FA without accessing the owner's private Gmail inbox.
  - Automated security test suite expanded to **11 / 11 passing**.
- **2026-12-31 — Homepage 4-Piece Showcase Curation & Auto Latest-4 API:**
  - Added `isFeatured` (`Boolean @default(false)`) and `featuredOrder` (`Int?`) with composite index `@@index([isFeatured, featuredOrder, createdAt])` to `Product` in `prisma/schema.prisma`.
  - Added `GET /api/v1/products/featured` (public, returns strictly up to 4 active products: Admin-pinned first in `featuredOrder ASC`, automatically filled up to 4 with newest `createdAt DESC` pieces) and Admin-only `PUT /api/v1/products/featured` (`setFeaturedProductsBodySchema` strict Zod max-4 + duplicate check + atomic transaction + `ADMIN_PRODUCTS_FEATURED_UPDATED` audit log; `[]` restores automatic Latest-4 mode).
  - Updated `deleteProduct` to atomically compact remaining `featuredOrder` slots and `updateProduct` to unpin if `isActive` is set to `false`.
  - Automated security & commerce test suite expanded to **12 / 12 passing**.
