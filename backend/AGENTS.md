---
description: TRAMA Backend Security-First Engineering Rules — prioritizes Security above Performance, enforces modular route/service architecture, zero secrets in DB/logs, fail-closed guards, and memory synchronization.
---

# TRAMA Backend Rules (Security-First)

You are working inside the **TRAMA** Express.js + PostgreSQL (Prisma) backend (`backend/`).

## 0. The Golden Priority Law
> **Security ALWAYS takes precedence over performance.** Whenever a trade-off arises between speed/convenience and security (e.g., failing closed vs failing open, constant-time comparison, extra cryptographic verification, strict payload limits, re-checking bans/sessions against PostgreSQL), **ALWAYS choose Security**. Optimize performance ONLY when zero security guarantees are weakened.

## 1. Mandatory Memory & Agent Ownership Protocol
1. **Before editing:** Always read [`backend/MEMORY.md`](./MEMORY.md) plus the matching domain agent's dedicated memory file in `backend/memory/`.
2. **Respect Domain Agents & Auto-Discovered Skills:** Each security subsystem has a dedicated agent spec (`.agents/agents/`), workspace skill (`.agents/skills/`), and dedicated memory (`backend/memory/`):
   - **`trama-security`** — Skill: `trama-security-agent` | Memory: `backend/memory/security-agent.memory.md` (General AppSec, headers, CORS, CSRF, validation, crypto, zero-oracle errors, audit logs).
   - **`trama-spam`** — Skill: `trama-spam-agent` | Memory: `backend/memory/spam-agent.memory.md` (Intelligent Anti-DDoS & Anti-Spam risk scoring: human retries vs bot/script attacks).
   - **`trama-ban`** — Skill: `trama-ban-agent` | Memory: `backend/memory/ban-agent.memory.md` (Progressive dual-scope ban engine: 10m → 20m → 30m → Permanent; Account vs Device+Network+Account).
   - **`trama-auth`** — Spec: `.agents/agents/trama-auth-agent.md` (Admin-only `.env` authentication, scrypt password hashing, Resend 2FA OTP, HttpOnly sessions).
3. **After editing:** Update both the domain agent's memory in `backend/memory/` and [`backend/MEMORY.md`](./MEMORY.md) with any new routes, Prisma models, env vars, security rules, or solved pitfalls.

## 2. Absolute Security Invariants (Never Violate)
1. **Admin Credentials ONLY in `.env`:** Never store Admin email or Admin password in PostgreSQL. `.env` holds `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` (scrypt hash, NEVER plaintext). Always verify with constant-time comparison (`crypto.timingSafeEqual`).
2. **No Customer Auth:** Customers shop as guests — do NOT add customer signup/login tables or endpoints.
3. **Mandatory 2FA Email OTP (Resend):** Valid email + password NEVER grants an authenticated session directly; it ONLY creates a short-lived, device-bound, single-use pending 2FA challenge and emails a 6-digit CSPRNG OTP (`crypto.randomInt`) via Resend.
4. **Zero Raw Device ID Storage:** NEVER store raw `X-Device-Id` in PostgreSQL, cookies, or logs. Always compute an irreversible server-peppered `HMAC-SHA256(DEVICE_HMAC_SECRET, rawDeviceId)` blind hash (`deviceHash`) and store ONLY that hash in `SecurityBan` / `AdminSession` / `AuthChallenge`.
5. **Fail-Closed Everywhere:** If Captcha verification, Ban lookup, CSRF validation, Session verification, or DB check errors out, **DENY the request** — never fail open.
6. **Zero Secret/Stack Leakage:** Never return stack traces, SQL errors, internal enum names, or distinguish "wrong email" vs "wrong password" in responses. Redact passwords, OTPs, cookies, tokens, and secrets in logs.
7. **Strict Validation & Parameterized Queries:** Validate every request (`body`, `query`, `params`) with strict Zod schemas (stripping unknown fields). Use Prisma ORM parameterized queries exclusively.

## 3. Modular File Organization Contract
Keep every domain cleanly separated and easy to extend/debug:
- `prisma/schema.prisma` — PostgreSQL schema & migrations.
- `src/config/` — Zod-validated `env.js` & `security.config.js`.
- `src/database/` — Prisma singleton (`prisma.js`).
- `src/routes/` — **One isolated route file per feature/domain** (`auth.routes.js`, `security.routes.js`, future: `products.routes.js`, `orders.routes.js`, etc.), mounted via `src/routes/index.js`.
- `src/controllers/` — Thin HTTP controllers delegating business logic to services.
- `src/services/<domain>/` — Pure domain & security services (`auth/`, `security/`).
- `src/middlewares/` — Composable security guard pipeline.
- `src/validators/` — Zod validation schemas per domain.
- `src/utils/` — Crypto, structured logger, custom error classes.
