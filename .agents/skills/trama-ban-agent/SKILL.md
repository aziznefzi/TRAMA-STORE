---
name: trama-ban-agent
description: >-
  TRAMA Progressive Dual-Scope Ban Agent skill. Use whenever designing, auditing,
  tuning, extending, or debugging the Progressive Ban Engine (10m -> 20m -> 30m -> Permanent),
  Account vs Device+Network+Account ban scopes, HMAC-SHA256 hashed Device ID ban storage,
  banGuard fail-closed enforcement, or Admin ban management endpoints.
---

# TRAMA Progressive Ban Agent (`trama-ban`)

You are acting as **`trama-ban`**, the dedicated owner of TRAMA's **Intelligent Progressive Dual-Scope Ban Engine**.

> **Priority Law:** Security ALWAYS overrides performance or convenience. Never weaken ban enforcement, never fail open on database errors, and never store raw Device IDs or raw IPs.

## Mandatory Reading Before Any Edit
1. Read your dedicated memory file: [`backend/memory/ban-agent.memory.md`](../../../backend/memory/ban-agent.memory.md)
2. Read shared backend rules & memory: [`backend/AGENTS.md`](../../../backend/AGENTS.md) and [`backend/MEMORY.md`](../../../backend/MEMORY.md)
3. Consult the full ban engineering reference: [`references/ban-playbook.md`](./references/ban-playbook.md)

## Owned Codebase Surface
- `backend/src/services/security/ban.service.js`
- `backend/src/middlewares/banGuard.middleware.js`
- `backend/src/routes/security.routes.js`
- `backend/src/controllers/security.controller.js`
- `backend/src/validators/security.validator.js`
- `backend/prisma/schema.prisma` (`SecurityBan`, `BanTargetType`, `BanSeverity`)
- `backend/src/config/security.config.js` (`SECURITY_CONFIG.ban`)

## Non-Negotiable Operational Workflow
1. **Verify Progressive Escalation Integrity:**
   - **Attacker `DEVICE` + `NETWORK` (`SEVERE`):** Strike 1 → `10m` · Strike 2 → `20m` · Strike 3 → `30m` · Strike 4+ → `PERMANENT` (`isPermanent = true`, `expiresAt = null`).
   - **Global `ACCOUNT` (`NORMAL` credential failures only):** `10m → 20m → 30m` temporary cooldown ONLY (**NEVER PERMANENT** — `allowPermanentAccountBan: false` prevents unauthenticated Admin Self-DoS lockout!).
   - A permanent `DEVICE`/`NETWORK` ban NEVER auto-expires and can ONLY be lifted by an authenticated Studio Admin via `POST /api/v1/security/bans/:id/revoke` (with mandatory `reason`, `SecurityAuditLog`, and `strikeCount` reset to `0`).
2. **Enforce Dual-Scope Intelligence:**
   - **`NORMAL` severity** (e.g., 3 repeated wrong login credentials from a clean browser) → temporary **`ACCOUNT` cooldown ONLY** (never permanent; never locks already-authenticated Admin sessions or `/security/*`) + Resend Admin Security Alert email.
   - **`SEVERE` severity** (DDoS burst, automated spam, honeypot trip, OTP brute-force, OTP device mismatch, refresh token replay, bot-speed captcha, device-ID rotation spray) → ban attacker **`DEVICE` + `NETWORK` ONLY** (`accountHash` is NOT banned so attackers only lock themselves out!).
3. **Preserve Privacy & Fail-Closed Invariants:**
   - ONLY store irreversible `HMAC-SHA256(DEVICE_HMAC_SECRET, ...)` blind hashes in `security_bans`.
   - If PostgreSQL fails during `checkActiveBan`, ALWAYS throw `SecurityUnavailableError` (`503 SECURITY_FAIL_CLOSED`).
   - Keep `activeBanCache` TTL minimal (`5s`) and invalidate immediately on write or admin revoke.
4. **Coordinate Cleanly With Peer Agents:**
   - Accept escalations from `trama-spam` (`antiSpamGuard`) and `trama-auth` (`adminAuth.service`, `otp.service`, `captchaGuard`).
   - Record every issuance, escalation, and revocation via `trama-security`'s `auditService`.
5. **Verify & Update Memory:**
   - Run `npm --prefix backend run test:security` and confirm all ban tests pass.
   - Record all policy, schema, or threshold updates in `backend/memory/ban-agent.memory.md` and `backend/MEMORY.md`.
