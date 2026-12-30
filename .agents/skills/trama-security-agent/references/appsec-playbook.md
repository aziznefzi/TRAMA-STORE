# TRAMA AppSec Engineering Playbook (`trama-security`)

## 1. Defense-in-Depth Request Pipeline
Every protected mutation on `/api/v1/auth/login` passes through 8 ordered security layers:
1. `securityHeaders` — `X-Request-Id`, `Cache-Control: no-store`, Helmet (CSP `default-src 'none'`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, HSTS in prod), strict `CORS_ORIGINS`.
2. `express.json({ limit: '16kb', strict: true })` + `cookieParser()` — blocks JSON payload bombs.
3. `deviceGuard.attachDeviceContext` — validates 64-hex `X-Device-Id`, computes `HMAC-SHA256` blind `deviceHash` + server-side `networkHash` + browser integrity metadata.
4. `csrfGuard` — requires `X-Requested-With: TRAMA-Studio` + allowlisted `Origin`/`Referer`.
5. `banGuard` — fail-closed PostgreSQL `SecurityBan` lookup (`DEVICE`, `NETWORK`, `ACCOUNT`).
6. `antiSpamGuard` — multi-signal bot/DDoS vs human-retry risk scoring (`trama-spam`).
7. `validateRequest` + `captchaGuard` — strict Zod validation + Cloudflare Turnstile Siteverify (fail-closed, `action` & `hostname` verified) and/or HMAC-signed single-use SVG Captcha.
8. `adminAuth.service` — constant-time `.env` credential verification → Resend 6-digit 2FA OTP → device-bound `HttpOnly; SameSite=Strict` rotating session cookies.

## 2. Stateless Client Device ID Architecture (Zero Storage)
- **Frontend (`frontend/src/utils/deviceId.js`):** Pure deterministic `generateDeviceId()` combining platform, CPU cores, deviceMemory, maxTouchPoints, language, timezone, screen geometry/DPR, AudioContext sample rate, WebGL GPU vendor/renderer, and Canvas 2D hash → SHA-256 hex. **ZERO `localStorage`, `sessionStorage`, `IndexedDB`, or cookies.**
- **Backend (`deviceIdentity.service.js`):** Immediately hashes `X-Device-Id` with `DEVICE_HMAC_SECRET` and pairs it with server-side `networkHash` so attackers spoofing or rotating headers via `curl` are caught by `DEVICE_ID_ROTATION_SPRAY` + `NETWORK` bans.

## 3. OWASP Top 10 Guardrails for Phase 2+ (Products, Variants, Checkout, Orders)
When reviewing upcoming phases, enforce these mandatory rules:
- **A01 Broken Access Control (RBAC & IDOR):** Protect ALL `/api/v1/admin/*` and `/api/v1/security/*` routes with `banGuard` + `requireValidDeviceId` + `requireAdminAuth`. Never trust client-supplied order/user IDs without ownership/token verification.
- **A04 Insecure Design (Business Logic / Pricing / Race Conditions):**
  - Client checkout sends ONLY `{ items: [{ variantId, qty }], shipping, couponCode, paymentMethod }`.
  - Backend computes ALL unit prices, coupon discounts, shipping rules, and totals **100% from PostgreSQL**.
  - Stock deduction MUST execute inside an **atomic PostgreSQL Transaction (`prisma.$transaction`)** using conditional update (`WHERE stock >= qty`) to eliminate overselling race conditions!
- **A05 Security Misconfiguration:**
  - Production `env.js` blocks startup if `COOKIE_SECURE !== true`, `RESEND_API_KEY` is missing, `TURNSTILE_HOSTNAMES` includes `localhost`/`127.0.0.1`, or any two crypto secrets match.
  - Cross-site deployments (Vercel Frontend + Render/Railway Backend): use Vercel Reverse Proxy Rewrites (`frontend/vercel.json` → `/api/:path*`) or shared parent domain so cookies remain 100% First-Party `SameSite=Strict`.
- **A07 Identification & Auth Failures:**
  - Refresh Token Rotation with `familyId`: reuse of any previously rotated refresh token revokes the entire session family and issues a `SEVERE` ban.
- **A09 Security Logging & Monitoring:**
  - Immutable `SecurityAuditLog` captures every login, OTP dispatch/failure, captcha failure, soft throttle, ban issuance, ban revocation, and device mismatch — with automatic secret redaction in `logger.util.js`.

## 4. Environment & Git Safety Checklist
- Root `.gitignore` + `backend/.gitignore` MUST block `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `node_modules/`, `dist/`.
- Before every `git push`, verify `git ls-tree -r --name-only HEAD` contains zero `.env` files and zero live API/secret keys.
