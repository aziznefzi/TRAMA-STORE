# TRAMA — The Atelier Edit

**Security-First Full-Stack Luxury Fashion Store & Studio Admin Platform**

TRAMA is a modern full-stack e-commerce application and administrative studio built around two core engineering pillars: **Quiet Luxury Editorial Craft** on the frontend and **Defense-in-Depth Application Security** on the backend.

Rather than relying on basic rate limits or naive password checks, TRAMA implements an integrated multi-agent security architecture combining **stateless device fingerprinting**, **composite Anti-Spam / Anti-DDoS risk scoring**, a **Progressive Dual-Scope Ban Engine**, **dual-layer Captcha**, and **mandatory Email 2FA with device-bound rotating sessions**.

> **Project 1 — TRAMA Storefront:** [https://trama-store-beta.vercel.app](https://trama-store-beta.vercel.app)  
> **Project 1 — All Products Catalog:** [https://trama-store-beta.vercel.app/products](https://trama-store-beta.vercel.app/products)  
> **Project 1 — Client Support Page:** [https://trama-store-beta.vercel.app/support](https://trama-store-beta.vercel.app/support)  
> **Project 1 — Studio Admin Portal (Direct URL Only — not linked via storefront buttons):** [https://trama-store-beta.vercel.app/studio](https://trama-store-beta.vercel.app/studio) *(or [/#studio](https://trama-store-beta.vercel.app/#studio))*  
> **Project 2 — LOAMY Garden Workwear (Shared Backend):** [https://trama-store-wst7.vercel.app](https://trama-store-wst7.vercel.app)  
> **Demo Admin Email:** `admindashbord.trama@gmail.com`  
> **Demo Admin Password:** `TramaStudio#2026!` *(2FA code is previewed on-screen in portfolio demo mode)*

---

## Table of Contents

1. [Project Overview & Features](#1-project-overview--features)
2. [Technology Stack](#2-technology-stack)
3. [Defense-in-Depth Request Pipeline](#3-defense-in-depth-request-pipeline)
4. [Intelligent Anti-Spam & Anti-DDoS Engine](#4-intelligent-anti-spam--anti-ddos-engine)
5. [Progressive Dual-Scope Ban Engine](#5-progressive-dual-scope-ban-engine)
6. [How Anti-Spam & Progressive Ban Work Together](#6-how-anti-spam--progressive-ban-work-together)
7. [Why These Security Systems Matter in Real E-Commerce](#7-why-these-security-systems-matter-in-real-e-commerce)
8. [Automated Security & Commerce Test Suite](#8-automated-security--commerce-test-suite)
9. [Local Setup & Deployment](#9-local-setup--deployment)
10. [Portfolio Demo Access (For Reviewers)](#10-portfolio-demo-access-for-reviewers)

---

## 1. Project Overview & Features

### Storefront (Guest Shopping Experience)
- **Zero-Friction Guest Checkout:** Shoppers browse, filter, and place orders without needing an account — reducing checkout friction while eliminating customer-credential attack surfaces.
- **4-Piece Homepage Showcase & Full Catalog (`/products`):** The homepage displays strictly 4 pieces — automatically showing the 4 newest arrivals when the catalog exceeds 4 items, with optional Admin curation to pin and order any 4 homepage pieces (`PUT /api/v1/products/featured`). Shoppers can browse and filter the complete catalog on `/products`.
- **Color-Linked Multi-Image Gallery:** Products support up to 30 color-assigned photos. Clicking any color swatch on a product card or Quick View modal immediately switches the garment photography to that color's images and angles.
- **Real-Time Stock & Server-Side Pricing:** Unit prices, promo coupon discounts, shipping thresholds, and atomic stock deductions (`WHERE stock >= qty` inside PostgreSQL transactions) are calculated **100% server-side** to prevent price tampering and overselling race conditions.
- **Dual Theme Identity:** Architected in both **Warm Linen Light Mode (`#f8f7f4`)** and **Deep Obsidian Dark Mode (`#090909`)** with `Cormorant Garamond` display typography and `Inter` UI typography.

### Studio Admin Dashboard (`/studio` or `/#studio` — Direct URL Only)
- **URL-Only Admin Entry:** No public "Studio Admin" buttons appear on the storefront; administrators access the dashboard exclusively via direct URL (`/studio` or `/#studio`).
- **Hardened Admin-Only 2FA Sign-In:** Credentials live strictly in `.env` (`scrypt` hashed, constant-time verification), guarded by Captcha, Honeypot, Anti-Spam, Progressive Ban checks, and mandatory 6-digit Email OTP via Resend.
- **Orders Management:** Full order details (product names, colors/sizes, unit prices, customer name, phone, shipping address, notes, totals) with direct **Accept Order (`Confirmed`)**, status updates, and **Delete Order** (automatically restoring stock for unfulfilled `Pending` orders).
- **Live Analytics & Statistics:** Real PostgreSQL KPIs (Revenue, Orders, Average Order Value, Low Stock Alerts), 7-bucket interactive Revenue/Orders chart, Order Status Breakdown, Top Performing Pieces, and live Security Shield telemetry.
- **Products & Variants CRUD:** Create, edit, and delete products, manage per-color/size SKU inventory, and attach multiple color-linked images either by **uploading directly from device** (magic-byte verified JPEG/PNG/WebP up to 5 MB — blocks SVG/XSS) or **pasting validated HTTPS URLs**.
- **Security Observability:** Immutable PostgreSQL `SecurityAuditLog`, active ban inspection, and Admin ban revocation (`POST /api/v1/security/bans/:id/revoke`).

---

## 2. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Material UI (MUI v7) + Outlined Icons |
| **Backend** | Node.js (ESM), Express.js, Prisma ORM, Zod (strict schema validation) |
| **Database** | PostgreSQL 16 (Local Docker / Supabase Session Pooler in production) |
| **Security & Auth** | `node:crypto` (`scrypt N=32768`, `HMAC-SHA256`, `timingSafeEqual`, CSPRNG `randomInt`), `jsonwebtoken` (`HS256` pinned), `helmet`, `cors`, `cookie-parser` |
| **Bot Defense & 2FA** | Cloudflare Turnstile (server-side Siteverify) + Vector `<path>` Self-Hosted SVG Captcha, Resend Email API |
| **Deployment** | Vercel (Frontend SPA + Security Headers & First-Party API Rewrite), Render (Node Backend), Supabase (Managed PostgreSQL) |

---

## 3. Defense-in-Depth Request Pipeline

Every request passes through an ordered, **fail-closed** security pipeline before reaching business logic:

```mermaid
flowchart TD
    A["Incoming HTTP Request"] --> B["1. Security Headers & Strict CORS (Helmet, 16kb JSON cap, X-Request-Id)"]
    B --> C["2. Stateless Device Identity (HMAC-SHA256 Device Hash + Server Network Hash)"]
    C --> D["3. CSRF Guard (X-Requested-With + Allowlisted Origin/Referer)"]
    D --> E["4. Progressive Ban Guard (Fail-Closed PostgreSQL Lookup)"]
    E -->|Active Ban| X1["403 TEMPORARY_BAN / PERMANENT_BAN"]
    E -->|DB Error| X2["503 SECURITY_FAIL_CLOSED"]
    E -->|Clean| F["5. Intelligent Anti-Spam & Anti-DDoS Risk Engine"]
    F -->|Human Retry Burst| X3["429 RATE_LIMITED (Zero Ban)"]
    F -->|Bot / Flood / Honeypot| G["Escalate to Ban Engine (DEVICE + NETWORK)"]
    G --> X1
    F -->|Clean| H["6. Strict Zod Validation (.strict())"]
    H --> I["7. Layer 1 Captcha (Turnstile / Vector Path SVG) & Admin Auth / 2FA OTP"]
    I --> J["8. Atomic PostgreSQL Service + Immutable SecurityAuditLog"]
```

### Core Cryptographic & Privacy Invariants
- **Zero Raw Device IDs or IPs Stored:** The frontend computes a deterministic 64-hex SHA-256 fingerprint on demand (`frontend/src/utils/deviceId.js`) with **zero `localStorage`, `sessionStorage`, `IndexedDB`, or cookie storage**. The backend immediately converts it into an irreversible server-peppered `HMAC-SHA256` blind hash before any database or log write.
- **Zero-Oracle Auth Responses:** `/api/v1/auth/login` and `/api/v1/auth/verify-otp` return identical generic `401` messages across malformed input, invalid captcha, wrong email, and wrong password — while always executing `scrypt` to eliminate timing side-channels.
- **Device-Bound Rotating Sessions:** Access (`15m`) and Refresh (`7d`) tokens live exclusively in `HttpOnly; SameSite=Strict; Secure` cookies bound to `deviceHash`. Replaying a previously rotated refresh token revokes the entire session `familyId` and bans the offending device/network.

---

## 4. Intelligent Anti-Spam & Anti-DDoS Engine

Naive rate limiters treat every burst identically — either leaving sites open to slow/distributed bots or banning real humans who accidentally double-click on slow Wi-Fi.

TRAMA's Anti-Spam Engine (`backend/src/services/security/antiSpam.service.js`) evaluates a **composite multi-signal risk score** using bounded in-memory LRU sliding windows (`10s` burst + `60s` sustained, capped at `15,000` buckets to prevent RAM-exhaustion DoS):

| Signal | Trigger Condition | Score | Intent |
| :--- | :--- | :---: | :--- |
| **Hidden Honeypot Field** | Non-empty invisible `website` input on login/checkout | `+90` | Immediate bot/scraper trap |
| **Global DDoS Flood** | `> 45 req / 10s` or `> 140 req / 60s` | `+80` | Volumetric flood protection |
| **Device-ID Rotation Spray** | `>= 4` distinct Device IDs on auth POSTs (`>= 6` on GETs) from 1 IP in `60s` | `+75` | Catches header-spoofing scripts trying to evade device bans |
| **Route-Specific Floods** | Checkout (`>6/10s`), Coupon (`>8/10s`), Auth (`>10/10s` bot / `>14/10s` headless) | `+75` | Stops fake-order spam, promo brute-forcing, and credential stuffing |
| **Automated Client / Missing Device ID** | Script User-Agent (`curl`, `python-requests`, `scrapy`, etc.) or invalid `X-Device-Id` on mutations | `+45` each | Catches raw external automation scripts |
| **Robotic Submission Speed** | Form submitted in `< 450ms` (`X-Client-Dwell-Ms`) | `+35` | Catches instant bot submits while keeping password-manager autofill (`450–899ms`, `+15`) safe |
| **Human Accidental Retry Grace** | Clean browser + valid Device ID + `0` malicious signals + `6..14` auth requests in `10s` | `+30` | Returns a polite `429 RATE_LIMITED` cooldown with **ZERO ban** |

### Risk Score Decision Boundaries
- **`0 – 24` → `ALLOW`:** Request proceeds cleanly.
- **`25 – 54` → `SOFT_THROTTLE`:** Returns `429 RATE_LIMITED` with `Retry-After` and logs `SPAM_SOFT_THROTTLE` — **never bans honest users**.
- **`55 – 74` → `BAN_NORMAL`:** Escalates to the Ban Engine for a temporary strike on the offending client.
- **`>= 75` → `BAN_SEVERE`:** Escalates immediately to the Ban Engine for a progressive **`DEVICE` + `NETWORK`** ban.

---

## 5. Progressive Dual-Scope Ban Engine

The Progressive Ban Engine (`backend/src/services/security/ban.service.js`) enforces persistent, **fail-closed** PostgreSQL restrictions (`security_bans`) with strict separation between **attackers** and the **legitimate Admin**:

### Escalation Schedule

| Strike | Attacker `DEVICE` + `NETWORK` (`SEVERE`) | Global `ACCOUNT` (`NORMAL` Wrong Password Cooldown) |
| :---: | :--- | :--- |
| **Strike 1** | `10 minutes` temporary ban | `10 minutes` temporary cooldown |
| **Strike 2** | `20 minutes` temporary ban | `20 minutes` temporary cooldown |
| **Strike 3** | `30 minutes` temporary ban | `30 minutes` temporary cooldown |
| **Strike 4+** | **`PERMANENT` Ban** *(never expires; Admin revoke only)* | **`30 minutes` cap (NEVER PERMANENT)** |

### Key Architectural Protections
1. **Anti-Self-DoS Immunity:** Unauthenticated spam, DDoS, honeypot, OTP brute-force, or token-replay attacks **ONLY ban the attacker's `DEVICE` and `NETWORK`**. They never ban or permanently lock the global Admin `ACCOUNT`, and already-authenticated Admin sessions (`/auth/me`, `/auth/refresh`, `/api/v1/security/*`) remain immune to external `ACCOUNT` cooldowns so an attacker can never lock the store owner out of their own dashboard.
2. **Fail-Closed Guarantee:** If PostgreSQL is unreachable during a ban check, `banGuard` throws `503 SECURITY_FAIL_CLOSED` and denies access rather than failing open.
3. **Clean Admin Revocation:** When an Admin revokes a ban (`POST /api/v1/security/bans/:id/revoke`), `strikeCount` resets to `0`, permanence is cleared, the short 5s cache invalidates immediately, and a `BAN_REVOKED_BY_ADMIN` audit event is recorded.

---

## 6. How Anti-Spam & Progressive Ban Work Together

The two systems operate as a closed feedback loop across every public and protected endpoint:

1. **Before processing anything (`banGuard`):** Known banned devices or networks are rejected in milliseconds before Anti-Spam, Captcha, `scrypt`, or order logic runs — conserving CPU and database capacity under attack.
2. **Behavioral evaluation (`antiSpamGuard`):** Requests from unbanned clients are scored across velocity, honeypot, browser integrity, dwell time, and device rotation.
   - If a **real human** accidentally clicks Refresh 8 times on slow Wi-Fi → `antiSpamGuard` detects clean browser signals + zero tampering → returns a gentle `429` pause → **Ban Engine is never called**.
   - If a **bot or malicious script** trips the honeypot, spams fake checkout orders, sprays promo codes, or rotates fake Device IDs → `antiSpamGuard` immediately hands off the hashed `deviceHash` + `networkHash` + forensic `signals` to `banService.recordViolation({ severity: 'SEVERE' })`.
3. **Progressive escalation (`banService`):** Each repeat offense automatically climbs `10m → 20m → 30m → PERMANENT`, dispatches an HTML-escaped security alert email to the Admin via Resend, and persists an immutable trail in `SecurityAuditLog`.
4. **Immediate enforcement:** On the very next request (even to a different route like `GET /api/v1/products` or `POST /api/v1/orders`), `banGuard` blocks the attacker's `deviceHash` and `networkHash` at the front door.

---

## 7. Why These Security Systems Matter in Real E-Commerce

E-commerce platforms are among the highest-value targets on the web. Every security subsystem in TRAMA addresses a concrete real-world threat:

- **Preventing Admin Account Takeover:** A compromised e-commerce admin panel allows attackers to alter prices, steal customer addresses/phones, redirect orders, or inject malicious links. Combining `.env`-only `scrypt` credentials, dual-layer Captcha, mandatory 2FA Email OTP, and device-bound `HttpOnly` sessions defeats phishing, credential stuffing, and cookie theft.
- **Stopping Fake-Order & Inventory Hoarding Bots:** Without checkout anti-spam and atomic stock transactions, automated bots can place hundreds of fake Cash-on-Delivery orders in seconds — draining real inventory (`stock = 0`) and paralyzing fulfillment.
- **Defeating Promo-Code Brute-Forcing & Scraping:** Dedicated `coupon` and `default` anti-spam profiles stop automated promo-code enumerators and DDoS scrapers while keeping browsing effortless for genuine shoppers.
- **Preventing Admin Lockout (Self-DoS) Attacks:** Many naive lockout systems lock the admin account permanently after N failed attempts — letting any anonymous attacker lock the store owner out of their business. TRAMA's dual-scope design isolates bans strictly to the attacker's `DEVICE + NETWORK`.
- **Zero False-Positive Friction for Real Customers:** Blind IP rate limits harm real buyers on flaky connections or privacy browsers. Multi-signal human grace (`429` soft throttle without banning) and Canvas-randomization detection in `deviceId.js` keep security invisible to legitimate users.

---

## 8. Automated Security & Commerce Test Suite

Run the full automated verification suite (11 end-to-end security and commerce suites):

```bash
npm --prefix backend run test:security
```

**Verified Scenarios (`11 / 11` passing):**
1. Security headers (`Helmet`), strict CORS allowlist, and CSRF custom-header guard.
2. Complete 2-step Admin Login (Captcha anti-replay + `.env` scrypt credentials + 2FA OTP + `HttpOnly; SameSite=Strict` cookies + device binding + Refresh Token Replay full-family revocation).
3. Intelligent Anti-Spam human retry grace (`10` rapid retries → polite `429`, `0` bans) vs honeypot bot (`SEVERE` `DEVICE + NETWORK` ban only) + raw Device ID privacy verification.
4. Progressive Ban Escalation (`ACCOUNT` temporary `10m → 20m → 30m` never permanent; `DEVICE + NETWORK` `10m → 20m → 30m → PERMANENT` + Admin revoke strike reset).
5. Fail-closed guarantees (PostgreSQL outage → `503 SECURITY_FAIL_CLOSED`; Turnstile bad hostname/upstream failure → rejected).
6. Zero-Oracle uniform `401` auth responses across malformed input, bad captcha, wrong email, and wrong password.
7. Admin Anti-Self-DoS immunity + Vector `<path>` SVG Captcha (zero plaintext `<text>`) + clean logout stale-tab refresh handling.
8. Atomic OTP concurrency guard (simultaneous redemption of the same valid OTP mints only 1 session) + production `env.js` strict startup checks.
9. Phase 2 Commerce APIs: Ban/Anti-Spam/Admin Auth enforcement on every route, magic-byte image upload verification (rejects disguised SVG/XSS), SSRF/XSS URL rejection, checkout honeypot ban, atomic coupon + stock order creation, Order Accept (`Confirmed`), Analytics overview, and Order/Product deletion.
10. Customer Reviews & Admin 3-Slot Curation: Guest review submission (zero raw Device ID storage), honeypot `SEVERE` ban, Admin-only curation strictly enforcing max 3 featured storefront slots in custom order, and deletion slot compaction.
11. Opt-In `PORTFOLIO_DEMO_OTP_PREVIEW` guard: strictly omitted (`undefined`) by default (`false`), and when explicitly enabled (`true`) previews the real Step-2 OTP for portfolio reviewers without weakening PostgreSQL challenge/device verification.

---

## 9. Local Setup & Deployment

### Prerequisites
- Node.js `20+` (or `22+`)
- PostgreSQL 16 (or Docker Desktop for local DB via `backend/docker-compose.yml`)

### Local Development
```bash
# 1. Start local PostgreSQL (bound strictly to 127.0.0.1:5432)
docker compose -f backend/docker-compose.yml up -d

# 2. Configure backend environment
cp backend/.env.example backend/.env
npm --prefix backend install
npm --prefix backend run hash-password   # Paste output into ADMIN_PASSWORD_HASH in backend/.env

# 3. Sync Prisma schema & start backend
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:push
npm --prefix backend run dev

# 4. Install & start frontend
# Project 1 — TRAMA (React 19 + Tailwind v4 + MUI v7 Storefront & Studio Admin)
npm --prefix frontend/project-1 install
npm --prefix frontend/project-1 run dev

# Project 2 — LOAMY (Plain HTML, CSS & JS Garden Workwear Store connected to the same backend)
npm --prefix frontend/project-2 install
npm --prefix frontend/project-2 run dev
```

### Production Architecture
- **Database:** Supabase PostgreSQL (Session Pooler URI with `?sslmode=require`, public Data API disabled).
- **Backend:** Render Web Service (`Root Directory: backend`, `Build: npm install && npx prisma generate && npx prisma db push`, `Start: node src/server.js`, `TRUST_PROXY=1`, `COOKIE_SECURE=true`, `CAPTCHA_PROVIDER=turnstile` or `both`).
- **Frontend — Project 1 (TRAMA):** Vercel (`Root Directory: frontend/project-1`, `VITE_API_BASE_URL=/api/v1`, with `frontend/project-1/vercel.json` CSP/Clickjacking headers and `/api/:path*` reverse-proxy rewrite so `SameSite=Strict` cookies stay First-Party).
- **Frontend — Project 2 (LOAMY):** Vercel (`Root Directory: frontend/project-2`, `VITE_API_BASE_URL=/api/v1`, plain HTML/CSS/JS build with `frontend/project-2/vercel.json` `/api/:path*` rewrite sharing the exact same TRAMA backend).

---

## 10. Portfolio Demo Access (For Reviewers)

> **Project 1 — TRAMA Storefront:** [https://trama-store-beta.vercel.app](https://trama-store-beta.vercel.app)  
> **Project 1 — All Products Catalog:** [https://trama-store-beta.vercel.app/products](https://trama-store-beta.vercel.app/products)  
> **Project 1 — Client Support Page:** [https://trama-store-beta.vercel.app/support](https://trama-store-beta.vercel.app/support)  
> **Project 1 — Studio Admin Portal (Direct URL Only):** [https://trama-store-beta.vercel.app/studio](https://trama-store-beta.vercel.app/studio) *(also reachable via [/#studio](https://trama-store-beta.vercel.app/#studio))*  
> **Project 2 — LOAMY Garden Workwear (Shared Backend):** [https://trama-store-wst7.vercel.app](https://trama-store-wst7.vercel.app)  
> **Backend API Health:** [https://trama-store.onrender.com/api/v1/health](https://trama-store.onrender.com/api/v1/health)

Because TRAMA is published as a live full-stack portfolio showcase while enforcing **real Captcha + `.env` `scrypt` Auth + Device-Bound 2FA OTP + Progressive Bans**:
- **Storefront Testing:** Open the live storefront link to browse garments, switch color-linked photography, submit a customer review, add items to the bag, and complete a full guest checkout order.
- **Studio Admin Demo Credentials (Portfolio Access):**
  - **Admin Email:** `admindashbord.trama@gmail.com`
  - **Admin Password:** `TramaStudio#2026!`
  - **2FA Verification Code (Step 2):** In portfolio demo mode (`PORTFOLIO_DEMO_OTP_PREVIEW=true` on Render), the generated 6-digit single-use OTP is displayed directly inside the Step-2 verification card so reviewers can test the real PostgreSQL 2FA & device-binding flow without needing access to the owner's private Gmail inbox. In private production stores, set `PORTFOLIO_DEMO_OTP_PREVIEW=false` (the secure default) so OTP codes are delivered exclusively via Resend Email.

---

## Author

Built by **Aziz Nefzi** as a security-first full-stack portfolio showcase.
