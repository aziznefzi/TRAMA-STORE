# TRAMA Ban Agent Playbook (`trama-ban`)

## 1. Progressive Escalation Matrix

| Strike | `DEVICE` / `NETWORK` (`SEVERE`) | `ACCOUNT` (`NORMAL` Credential Cooldown Only) | Unlock Condition |
| :--- | :--- | :--- | :--- |
| **1** | `10 minutes` (`isPermanent: false`) | `10 minutes` (`isPermanent: false`) | Cooldown expires or Admin revoke |
| **2** | `20 minutes` (`isPermanent: false`) | `20 minutes` (`isPermanent: false`) | Cooldown expires or Admin revoke |
| **3** | `30 minutes` (`isPermanent: false`) | `30 minutes` (`isPermanent: false`) | Cooldown expires or Admin revoke |
| **4+** | **`PERMANENT`** (`expiresAt: null`) | **`30 minutes` cap (NEVER PERMANENT)** | Authenticated Admin revoke (resets `strikeCount` to `0`) |

## 2. Dual-Scope Decision Rules

| Trigger Source | Severity | Scopes Banned | Admin Resend Alert |
| :--- | :--- | :--- | :--- |
| 3 wrong credentials in 15m (clean browser) | `NORMAL` | `ACCOUNT` temporary cooldown only (never locks active sessions) | Yes |
| Suspicious sustained probe (Risk 55–74) | `NORMAL` | Attacker `DEVICE` + `NETWORK` only | Yes |
| Honeypot field filled (`website`) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| DDoS burst (`>30/10s` or `>90/60s`) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| Auth flood (`>10/10s` bot or `>14/10s` headless) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| Device-ID rotation spray (`>=4` POST / `>=6` GET / 60s) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| Raw script UA + missing Device ID on auth | `SEVERE` | Attacker `DEVICE` (if present) + `NETWORK` only | Yes |
| Bot-speed Captcha solve (`< 1000ms`) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| OTP brute-force (4 wrong OTPs) | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |
| OTP or Refresh Token device mismatch / replay | `SEVERE` | Attacker `DEVICE` + `NETWORK` only | Yes |

## 3. Priority Order When Multiple Bans Match
When `checkActiveBan` matches multiple active rows in `security_bans`, return the strongest enforcement in this exact order:
1. `isPermanent === true` first
2. Target priority: `DEVICE (3)` > `NETWORK (2)` > `ACCOUNT (1)`
3. Highest `strikeCount`

## 4. Database & Privacy Guardrails
- Composite unique key: `@@unique([targetType, targetHash])` ensures strike counters accumulate deterministically per entity without duplicate rows.
- Raw `X-Device-Id` and raw client IP addresses MUST NEVER enter `security_bans`, `lastSignals`, or HTTP responses.
- Admin listing (`GET /api/v1/security/bans`) exposes only a truncated preview (`targetHash.slice(0, 12) + '…'`), never even the full HMAC hash unnecessarily.

## 5. Phase 2+ Extension Pattern (Storefront Checkout & Coupons)
When future Phases add guest Checkout (`/api/v1/orders`) and Coupon checks (`/api/v1/coupons`):
- Mount `banGuard({ includeAccountScope: false })` on public storefront mutation routes so a guest attacker banned by `DEVICE` or `NETWORK` is blocked from spamming fake orders or brute-forcing promo codes, while an `ACCOUNT` lockout on Admin login NEVER blocks innocent shoppers!
- Escalate guest coupon-spraying / fake-order floods as `SEVERE` with `accountHash: null` (banning `DEVICE` + `NETWORK` only).
