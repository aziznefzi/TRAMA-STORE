# TRAMA General Security Agent Memory (`trama-security`)

> Dedicated persistent memory for **`trama-security`** (AppSec & Infrastructure Security Guardian).
> **Protocol:** Read before auditing or modifying any security control, middleware, crypto utility, env rule, or deployment config. Log every AppSec hardening decision and pitfall here.

---

## 1. Active Security Posture Snapshot
- **Golden Rule:** Security > Performance at every boundary.
- **Admin Credentials:** Strictly in `backend/.env` (`ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH` via `scrypt N=32768, r=8, p=1`, min 12 chars, NEVER stored in PostgreSQL). Always runs `verifyPassword` even on email mismatch (constant-time anti-enumeration).
- **Zero-Oracle Auth Responses:** `/api/v1/auth/login` returns uniform `401 INVALID_LOGIN_DETAILS` across validation, Captcha, email, and password failures; `/api/v1/auth/verify-otp` returns uniform `401 INVALID_VERIFICATION_DETAILS`. Real diagnostic details go strictly into PostgreSQL `security_audit_logs`.
- **Dual-Layer Captcha:** Supports `self_hosted` (HMAC-SHA256 signed, single-use nonce, device-bound, 3m TTL, >=1s human solve time), `turnstile` (Cloudflare Siteverify fail-closed with `success === true`, `action === 'admin_login'`, hostname allowlist), and `both` (active in local `.env`).
- **Stateless Client Device ID:** `frontend/src/utils/deviceId.js` computes a deterministic 64-hex SHA-256 fingerprint on demand (zero `localStorage`, `sessionStorage`, `IndexedDB`, or cookies). Backend hashes it via `HMAC-SHA256(DEVICE_HMAC_SECRET, ...)` immediately.
- **Session & Cookie Security:** `HttpOnly`, `SameSite=Strict`, `Secure` (`true` in production), `path: '/api/v1'`, bound to `deviceHash`, verified against PostgreSQL `admin_sessions` on every request, Refresh Token Rotation with `familyId` replay detection -> full family revocation + `SEVERE` ban.
- **HTTP & CSRF Defense:** Helmet (`frameguard: deny`, `noSniff`, `no-referrer`, strict CSP, HSTS in prod), `x-powered-by` disabled, `16kb` JSON body cap, strict `CORS_ORIGINS`, CSRF custom header (`X-Requested-With: TRAMA-Studio`) + trusted `Origin`/`Referer`.
- **Log Redaction:** `logger.util.js` automatically redacts passwords, OTPs, tokens, cookies, `x-device-id`, secrets, and API keys.

---

## 2. Owned Files
- `backend/src/config/env.js` & `backend/src/config/security.config.js`
- `backend/src/middlewares/securityHeaders.middleware.js`, `csrfGuard.middleware.js`, `deviceGuard.middleware.js`, `validate.middleware.js`, `error.middleware.js`
- `backend/src/services/security/deviceIdentity.service.js`, `audit.service.js`
- `backend/src/utils/crypto.util.js`, `errors.util.js`, `logger.util.js`
- `frontend/src/utils/deviceId.js`
- Root `.gitignore` & `backend/.gitignore`

---

## 3. Solved Security & Environment Pitfalls
1. **Windows Node v24 Outbound HTTPS TLS:** Node v24 failed `fetch()` to `challenges.cloudflare.com` and `api.resend.com` with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` without Windows OS root certificates. Fixed via `node --use-system-ca src/server.js` in `nodemon.json` (never disabled TLS verification!). On Linux production hosts (Render/Railway), plain `node src/server.js` works natively with Mozilla CA bundle.
2. **Windows Docker Desktop IPv6 Loopback:** Prisma Rust engine timed out on `localhost:5432` (`::1`). Fixed by binding `127.0.0.1:5432:5432` in `docker-compose.yml` (bonus: prevents LAN exposure) and using `127.0.0.1:5432` in local `DATABASE_URL`.
3. **Dotenv CWD Sensitivity:** Fixed `env.js` to load `backend/.env` relative to `import.meta.url` so env loading never breaks when started from project root.
4. **React 19 StrictMode Turnstile Race:** Fixed `AdminLoginGate.jsx` with clean unmount cleanup (`window.turnstile.remove`) and submit gate until `turnstileToken` is ready, plus `loadCaptcha({ clearError: false })` so error banners stay visible.
5. **Cross-Site `SameSite=Strict` Deployment Note:** When Frontend is on Vercel (`*.vercel.app`) and Backend is on Render/Railway, use a Vercel reverse-proxy rewrite (`frontend/vercel.json` -> `/api/:path*`) or shared parent domain so cookies remain First-Party `SameSite=Strict`.
6. **GitHub Secret Hygiene Verified (2026-12-29):** Pushed `116` files to `aziznefzi/TRAMA-STORE` (`main`) after regex secret scan confirmed zero `.env` files and zero live keys/hashes in `HEAD`.

---

## 4. Automated Verification Baseline
- `npm --prefix backend run test:security` → **10 / 10 passing** (hardened 2026-12-30):
  1. Headers, CORS & CSRF Guard
  2. Full 2-Step Login + Captcha Anti-Replay + OTP + Device Binding + Refresh Token Replay Family Revocation
  3. Anti-Spam Human Retry (`10` rapid retries -> polite `429` with `0` bans) vs Bot Honeypot (`SEVERE` attacker `DEVICE+NETWORK` ban ONLY — never `ACCOUNT`) + Raw Device ID Privacy
  4. Progressive Ban Escalation (`ACCOUNT` temporary `10m->20m->30m` NEVER permanent; `SEVERE` `DEVICE+NETWORK` `10m->20m->30m->PERMANENT` + `revokeBan` resets strikeCount)
  5. Fail-Closed Guarantees (DB outage -> `503`, Turnstile bad hostname/network failure -> rejected)
  6. Zero-Oracle Uniform Auth Errors (`401 INVALID_LOGIN_DETAILS` across malformed/captcha/email/password)
  7. Admin Anti-Self-DoS Immunity + Vector `<path>` SVG Captcha (zero `<text>`) + Clean Logout stale-tab refresh (`401 SESSION_REVOKED`, no false ban)
  8. Atomic OTP Concurrency Guard (2 simultaneous valid OTP redemptions -> only 1 succeeds) + Production `env.js` rejects `self_hosted`-only captcha
  9. Phase 2 Commerce APIs (Products, Orders, Analytics, Coupons, Magic-Byte Image Uploads, Checkout Honeypot Ban)
  10. Customer Reviews (Guest Submit + Zero Raw Device ID Storage, Honeypot `SEVERE` Ban, Admin-Only Curation enforcing max 3 Featured Slots in custom order, Deletion slot compaction)
