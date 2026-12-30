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

## 2. Phase 1 Scope — Admin Auth & Multi-Layer Defense (Active)
> Future phases (Products, Variants, Orders, Coupons, Checkout) are intentionally NOT built yet until Phase 1 is complete and verified.

### Active Routes (`src/routes/`)
| Route File | Mount Path | Endpoints |
| :--- | :--- | :--- |
| `src/routes/auth.routes.js` | `/api/v1/auth` | `GET /captcha`, `POST /login`, `POST /verify-otp`, `POST /resend-otp`, `POST /refresh`, `POST /logout`, `GET /me` |
| `src/routes/security.routes.js` | `/api/v1/security` | `GET /bans`, `POST /bans/:id/revoke`, `GET /audit-logs`, `GET /telemetry` *(Admin session required)* |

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
- **Strike 1:** `10 minutes`
- **Strike 2:** `20 minutes`
- **Strike 3:** `30 minutes`
- **Strike 4+:** `PERMANENT`
- **Normal violations** (e.g., failed login attempts without bot signatures): **Account-only ban** + security alert email sent to Admin via Resend.
- **Severe attacks** (DDoS burst, automated spam, honeypot tripped, forged/missing device fingerprint flood, OTP brute-force, ban circumvention): **Device (`deviceHash`) + Network (`networkHash`) + Account Ban**.

---

## 3. PostgreSQL Schema (`prisma/schema.prisma`)
- **`SecurityBan`:** Stores progressive ban records keyed ONLY by encrypted/hashed identifiers (`targetType`: `ACCOUNT | DEVICE | NETWORK`, `targetHash` = HMAC-SHA256 blind hash, `strikeCount`, `severity`, `expiresAt`, `isPermanent`, `revokedAt`, `reason`, `lastSignals`). **Zero raw Device IDs or Admin credentials.**
- **`AuthChallenge`:** Pending Step-2 2FA email OTP challenges (`challengeId`, `otpHash`, `deviceHash`, `networkHash`, `attempts`, `maxAttempts`, `expiresAt`, `consumedAt`, `resendCount`, `lastResendAt`).
- **`AdminSession`:** Active revocable Admin sessions (`refreshTokenHash`, `deviceHash`, `networkHash`, `expiresAt`, `revokedAt`, `lastSeenAt`).
- **`SecurityAuditLog`:** Immutable security event trail (`eventType`, `severity`, `actorHash`, `deviceHash`, `networkHash`, `requestId`, `metadata`, `createdAt`).

---

## 4. Dedicated Security Agents Registry
- **`trama-security`** — `.agents/agents/trama-security-agent.md`
- **`trama-auth`** — `.agents/agents/trama-auth-agent.md`
- **`trama-spam`** — `.agents/agents/trama-spam-agent.md`
- **`trama-ban`** — `.agents/agents/trama-ban-agent.md`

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
