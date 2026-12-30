# TRAMA Anti-Spam & Anti-DDoS Playbook (`trama-spam`)

## 1. Composite Risk Scoring Model (`antiSpam.service.js`)

| Signal | Condition | Risk Points | Classification |
| :--- | :--- | :---: | :--- |
| **Honeypot Tripped** | Hidden `website` form field non-empty | `+90` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Global DDoS Burst** | `> 30 req / 10s` (per IP or Device) | `+80` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Global Sustained Flood** | `> 90 req / 60s` (per IP) | `+80` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Auth Route Flood (Bot/Suspicious)** | `> 10 req / 10s` or `> 25 req / 60s` on `/auth/*` | `+75` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Headless Browser Auth Flood** | Clean browser `> 14 req / 10s` or `> 35 req / 60s` | `+75` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Device-ID Rotation Spray** | `>= 4` distinct IDs on auth POST (`>= 6` on GET) / 60s | `+75` | Immediate `BAN_SEVERE` (`DEVICE + NETWORK`) |
| **Missing / Malformed Device ID** | Auth mutation without valid 64-hex `X-Device-Id` | `+45` | Combines with UA/dwell -> `BAN_SEVERE` |
| **Automated Script Client** | `curl`, `wget`, `python-requests`, `axios`, `scrapy`, empty UA on auth mutation | `+45` | Combines with missing Device ID -> `BAN_SEVERE` |
| **Robotic Instant Dwell Time** | `X-Client-Dwell-Ms < 450ms` on mutation submit | `+35` | Strong bot automation signal |
| **Fast Autofill Dwell Time** | `450ms <= X-Client-Dwell-Ms < 900ms` | `+15` | Mild signal only (human password-manager safe!) |
| **Missing `Accept-Language`** | Auth mutation lacking browser language header | `+20` | Headless/raw script signal |
| **Human Accidental Retry Grace** | Clean browser + valid Device ID + `0` malicious signals + `6..14` auth hits in `10s` | `+30` | `SOFT_THROTTLE` (`429`, **ZERO ban**) |

## 2. Decision Thresholds (`SECURITY_CONFIG.antiSpam.risk`)
- **`0 – 24` → `ALLOW`:** Request proceeds cleanly.
- **`25 – 54` → `SOFT_THROTTLE`:** Returns `429 RATE_LIMITED` + `Retry-After: 12` + `SPAM_SOFT_THROTTLE` audit event. **Does NOT create a ban.**
- **`55 – 74` → `BAN_NORMAL`:** Calls `banService.recordViolation({ severity: 'NORMAL' })` (`ACCOUNT` ban + Admin Resend alert).
- **`>= 75` → `BAN_SEVERE`:** Calls `banService.recordViolation({ severity: 'SEVERE' })` (`DEVICE + NETWORK + ACCOUNT` ban + Admin Resend alert).

## 3. Why Normal 2FA Login Never False-Positives
A complete legitimate Studio Admin login sends:
1. `GET /api/v1/auth/captcha`
2. `POST /api/v1/auth/login`
3. `POST /api/v1/auth/verify-otp`
4. `GET /api/v1/auth/me`
That is `3–4` auth hits in 10s — safely below `humanAuthSoftLimitPer10s: 5`. Even if the Admin accidentally double-clicks Refresh twice (`6` hits), they only get a polite `429` pause, never a Device Ban.

## 4. Infrastructure & Scaling Roadmap
- **Single Persistent Server (Render / Railway):** Bounded in-memory LRU sliding windows (`maxTrackedBuckets: 15_000`) provide sub-millisecond evaluation and RAM-DoS immunity.
- **Multi-Instance / Serverless Scale (Future):** Swap `networkBuckets` / `deviceBuckets` in `antiSpam.service.js` to Redis (`INCR` + `PEXPIRE` / Lua sliding window) while keeping the exact same `evaluateRequest()` contract!
- **Phase 2+ Route Profiles:** Add `profile: 'catalog' | 'checkout' | 'coupon' | 'auth'` options to `antiSpamGuard` so high-frequency guest browsing stays smooth while guest checkout spamming and promo-code brute-forcing trigger immediate `DEVICE + NETWORK` bans.
