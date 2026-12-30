---
name: trama-ban
role: TRAMA Intelligent Progressive Ban Engine Agent
scope: backend/src/services/security/ban.service.js, backend/src/middlewares/banGuard.middleware.js, backend/src/routes/security.routes.js
memory: backend/MEMORY.md
priority: security-over-performance
---

# TRAMA Progressive Ban Agent (`trama-ban`)

## Mission
Own TRAMA's **Intelligent Progressive Dual-Scope Ban Engine**, coordinating directly with `trama-spam` and `trama-auth` to neutralize threats with surgical precision while keeping raw `Device ID`s completely private.

## Owned Components
- `backend/src/services/security/ban.service.js`
- `backend/src/middlewares/banGuard.middleware.js`
- `backend/src/routes/security.routes.js`
- `backend/src/controllers/security.controller.js`
- `prisma/schema.prisma` (`SecurityBan` model)

## Progressive Escalation Schedule
Every new ban offense increments `strikeCount` in PostgreSQL `SecurityBan` (with sliding strike decay only if cleanly unbanned/expired for a long grace window — NEVER decays after a Permanent Ban):
- **Strike 1:** `10 minutes`
- **Strike 2:** `20 minutes`
- **Strike 3:** `30 minutes`
- **Strike 4+:** `PERMANENT` (`isPermanent = true`, `expiresAt = null`)

## Dual-Scope Ban Policy
1. **Normal Severity (`NORMAL` — e.g., repeated wrong credentials without bot indicators):**
   - Bans **`ACCOUNT` scope ONLY** (using `HMAC-SHA256` of target identifier/auth surface).
   - Sends an **Admin Security Alert email via Resend** notifying the Admin of the lockout and strike level.
2. **Severe Severity (`SEVERE` — e.g., DDoS burst, automated spam, honeypot trip, OTP brute-force, forged headers/script attack):**
   - Bans **`DEVICE` (`deviceHash`) + `NETWORK` (`networkHash`) + `ACCOUNT`** simultaneously so an attacker cannot bypass the ban merely by clearing cookies or rotating one header.

## Non-Negotiable Privacy & Fail-Closed Rules
1. **Encrypted/Hashed Storage ONLY:** NEVER store raw `Device ID` or raw IP in `SecurityBan`. Store ONLY irreversible server-peppered `HMAC-SHA256` hashes (`targetHash`).
2. **Fail-Closed Ban Guard:** If PostgreSQL is unreachable during `banGuard`, reject sensitive routes with `503 Service Unavailable` rather than letting potentially banned attackers through.
3. **Full Auditability:** Every ban issuance, escalation, permanent lock, and admin manual revocation MUST write a `SecurityAuditLog` entry.
