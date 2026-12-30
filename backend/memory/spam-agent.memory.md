# TRAMA Anti-Spam & Anti-DDoS Agent Memory (`trama-spam`)

> Dedicated persistent memory for **`trama-spam`** (Intelligent Anti-DDoS & Anti-Spam Risk Engine).
> **Protocol:** Read before tuning thresholds, adding signals, or wiring `antiSpamGuard` on new routes. Record every tuning decision and false-positive fix here.

---

## 1. Active Thresholds & Signals (`src/config/security.config.js`)
- **Memory Cap (Anti-Memory-DoS):** `maxTrackedBuckets = 15,000` (LRU eviction + sliding window timestamp pruning).
- **Sliding Windows:** `10s` burst (`shortWindowMs`), `60s` sustained (`mediumWindowMs`), `5m` auth probe (`authWindowMs`).
- **Human Grace Soft Limits (No Ban — `429` only for Clean Browser Profile):**
  - `humanAuthSoftLimitPer10s: 5`, `humanAuthSoftMaxPer10s: 14`, `humanAuthSoftMaxPer60s: 35` (accidental double-clicks & flaky Wi-Fi retries get polite `429` with **ZERO ban**; `>14/10s` or `>35/60s` escalates as headless automation).
  - `humanGlobalSoftLimitPer10s: 20`
  - Fast human autofill dwell (`450–899ms`) adds only mild `+15` (stays `ALLOW` when clean); robotic dwell `< 450ms` adds `+35`.
- **Hard Attack / DDoS Ceilings (`BAN_SEVERE` → Attacker `DEVICE + NETWORK` ONLY, NEVER `ACCOUNT`):**
  - `ddosBurstPer10s: 30` · `ddosSustainedPer60s: 90`
  - Suspicious/automated client auth flood: `authFloodPer10s: 10`, `authFloodPer60s: 25`
  - `DEVICE_ID_ROTATION_SPRAY`: `>= 4` distinct Device IDs on auth mutations (`>= 6` on auth GETs) from 1 IP in 60s (`+75`).
  - `HONEYPOT_TRIGGERED`: non-empty hidden `website` field (`+90`).
  - `MISSING_OR_INVALID_DEVICE_ID` (`+45`) + `AUTOMATED_CLIENT_SIGNATURE` (`+45`) on auth mutations → immediate `>= 90` `BAN_SEVERE`.
- **Risk Boundaries:**
  - `25..54` → `SOFT_THROTTLE` (`429 RATE_LIMITED`, `Retry-After: 12`, ZERO ban)
  - `55..74` → `BAN_NORMAL` (escalates to `trama-ban` with `accountHash: null` → attacker `DEVICE + NETWORK`)
  - `>= 75` → `BAN_SEVERE` (escalates to `trama-ban` with `accountHash: null` → attacker `DEVICE + NETWORK` progressive ban)

---

## 2. Owned Files & Integrations
- **Service:** `backend/src/services/security/antiSpam.service.js`
- **Middleware:** `backend/src/middlewares/antiSpamGuard.middleware.js`
- **Telemetry Endpoint:** `GET /api/v1/security/telemetry` (Admin-only live counters: `trackedNetworks`, `trackedDevices`, `totalEvaluated`, `totalSoftThrottled`, `totalEscalatedNormal`, `totalEscalatedSevere`).
- **Frontend Signals:** `frontend/src/components/admin/AdminLoginGate.jsx` renders hidden `sr-only` `website` honeypot + `frontend/src/services/authApi.js` sends `X-Client-Dwell-Ms` and deterministic `X-Device-Id`.

---

## 3. Solved Pitfalls & Calibration History
- **2026-12-29 — False-Positive Tuning Fix:** Initial `humanAuthSoftLimitPer10s: 3` throttled a legitimate 2FA flow (`GET /captcha` + `POST /login` + `POST /verify-otp` + `POST /refresh`) within 10s. Raised to `5` (`authFloodPer10s: 10`, `authFloodPer60s: 25`) — verified by Test #2 (smooth 2FA) and Test #3 (`6` rapid human clicks -> gentle `429` with `0` bans, while honeypot trip -> immediate `DEVICE + NETWORK + ACCOUNT` ban).

---

## 4. Phase 2+ Backlog (Spam Agent)
- Implemented route-specific profiles (`auth`, `checkout`, `coupon`, `review`, `default`) in `antiSpamGuard` so shoppers browsing freely never trip throttles while fake-order spam, review-spam bots (`reviewSoftLimitPer10s: 2`, `reviewFloodPer10s: 5`, `reviewFloodPer60s: 10`), and promo-code brute-forcing escalate immediately to `trama-ban`.
- Prepare optional Redis backing adapter (`RedisAntiSpamStore`) for horizontal multi-instance production scaling.
