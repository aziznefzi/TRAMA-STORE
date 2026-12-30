# TRAMA Ban Agent Memory (`trama-ban`)

> Dedicated persistent memory for **`trama-ban`** (Progressive Dual-Scope Ban Engine).
> **Protocol:** Read before modifying any ban logic or schema. Append every threshold change, scope adjustment, incident finding, or test update after completing work.

---

## 1. Active Policy Snapshot (`src/config/security.config.js`)
- **Attacker `DEVICE` + `NETWORK` Escalation (`SEVERE` — spam, DDoS, tampering, honeypot, OTP brute-force, token replay):**
  - Strike 1 → `10 minutes`
  - Strike 2 → `20 minutes`
  - Strike 3 → `30 minutes`
  - Strike 4+ → `PERMANENT` (`isPermanent: true`, `expiresAt: null`)
- **Global `ACCOUNT` Scope (`NORMAL` — repeated wrong credentials only):**
  - Strike 1 → `10m` · Strike 2 → `20m` · Strike 3+ → `30m` (**NEVER PERMANENT** — `allowPermanentAccountBan: false` prevents unauthenticated Admin Self-DoS lockout!).
- **Dual-Scope Mapping:**
  - `NORMAL` → Temporary `ACCOUNT` cooldown only (+ Resend Admin Security Alert email). Authenticated Admin endpoints (`/auth/me`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/api/v1/security/*`) use `includeAccountScope: false` so an authenticated Admin can never be locked out of ban management.
  - `SEVERE` → `DEVICE` + `NETWORK` scopes ONLY (`accountHash` is ignored on `SEVERE` so attackers only ban themselves, never the Admin account) + Resend Admin Security Alert email.
- **Credential Failure Trigger:** `3` invalid login attempts within `15 minutes` (tracked per `deviceHash || networkHash`, max 5,000 keys) → `NORMAL` temporary `ACCOUNT` cooldown.
- **OTP Brute-Force Trigger:** `4` invalid OTP attempts or device mismatch → `SEVERE` (`DEVICE + NETWORK`) progressive strike.
- **Revocation Reset:** `revokeBan` resets `strikeCount: 0`, `isPermanent: false`, `expiresAt: null` so unbanned legitimate users start with a clean slate.
- **Concurrency Safety:** `upsertProgressiveBan` retries cleanly on Prisma `P2002` unique race conditions.
- **Cache Policy:** `5,000ms` TTL, max `10,000` entries, immediate invalidation on `recordViolation` and `revokeBan`.

---

## 2. Database & Code Registry
- **Prisma Model:** `SecurityBan` (`security_bans`), unique index `[targetType, targetHash]`, lookup index `[targetType, targetHash, isPermanent, expiresAt]`.
- **Service:** `backend/src/services/security/ban.service.js`
- **Middleware:** `backend/src/middlewares/banGuard.middleware.js` *(Fail-Closed: throws `503 SECURITY_FAIL_CLOSED` on DB error)*
- **Admin Routes:** `backend/src/routes/security.routes.js` (`GET /api/v1/security/bans`, `POST /api/v1/security/bans/:id/revoke`)
- **Frontend Countdown UI:** `frontend/src/components/admin/AdminLoginGate.jsx` renders live `MM:SS` ban countdown or Permanent Lockout alert banner.

---

## 3. Verified Security Guarantees & Solved Pitfalls
- **Privacy Verified:** Automated test #3 confirms raw `X-Device-Id` NEVER appears in `SecurityBan` or `SecurityAuditLog` — only irreversible `HMAC-SHA256` blind hashes.
- **Exact Escalation Verified:** Automated test #4 confirms `10m -> 20m -> 30m -> PERMANENT` and confirms `NORMAL` never creates a `DEVICE` ban.
- **Fail-Closed Verified:** Automated test #5 simulates a PostgreSQL outage during `banGuard` and confirms `503 SECURITY_FAIL_CLOSED` blocks the request.
- **Live PostgreSQL Observation (2026-12-29):** Verified real `ACCOUNT` Strike 1 (`10m`) persisted in Docker PostgreSQL `trama_db` after 3 failed login attempts during local testing and auto-expired cleanly after 10 minutes.

---

## 4. Phase 2+ Backlog (Ban Agent)
- Mount `banGuard({ includeAccountScope: false })` on upcoming Storefront Checkout (`/api/v1/orders`) and Coupon verification routes so `DEVICE`/`NETWORK` bans block abusive shoppers without `ACCOUNT` admin lockouts affecting legitimate guests.
- Add Admin UI panel inside Studio Admin (`Security & Bans` view) wired to `GET /api/v1/security/bans` and `POST /api/v1/security/bans/:id/revoke`.
