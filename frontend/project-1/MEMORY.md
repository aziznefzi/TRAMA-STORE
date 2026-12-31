# TRAMA Frontend Memory

> Persistent design & engineering memory for the **TRAMA** (`The Atelier Edit`) frontend.
> **Protocol:** Read this file before starting any frontend change. Append new components, routes, tokens, solved bugs, and design decisions after completing work.

---

## 1. Brand & Visual Identity Snapshot
- **Brand Name:** `TRAMA` *(Italian for woven fabric/weft)*
- **Creative Direction (5-Line Anchor):**
  1. **Character:** Quiet luxury fashion atelier — calm, editorial, tactile, confident without shouting.
  2. **World:** Sunlit architectural concrete, raw linen, espresso wool, and crisp gallery white or obsidian black.
  3. **Signature Detail:** Custom woven-ligature `TRAMA` wordmark + `1px` architectural hairlines (`border-line`) + warm earth accent (`#8c5a3c` / `#b07a56`).
  4. **Light Palette:** Canvas `#f8f7f4`, Paper `#ffffff`, Panel `#f0ede7`, Ink `#141414`, Muted `#6b6863`, Line `#e6e4df`, Earth `#8c5a3c`.
  5. **Dark Palette:** Deep dark black canvas `#090909`, Paper `#121212`, Panel `#181818`, Ink `#f5f3ee`, Muted `#9b9790`, Line `#242321`, Earth `#b07a56`.
- **Typography:** `Cormorant Garamond` (editorial serif headings) + `Inter` (UI, forms, prices, tables). Loaded via Google Fonts `<link>` in `frontend/index.html`.
- **Language & Direction:** English (`en`, LTR).
- **Unified App Architecture:** Storefront (`/`) and Studio Admin (`#studio`) live inside the **same React project**, sharing ThemeContext, StoreContext, Design Tokens, and components while keeping separate page layouts.

---

## 2. Current Frontend Architecture & File Registry

### Core Entry & Theme
| File | Responsibility |
| :--- | :--- |
| `frontend/index.html` | Declares CSS cascade layer order (`@layer theme, base, mui, components, utilities;`), `<meta name="emotion-insertion-point" />`, and Google Fonts. |
| `frontend/src/index.css` | Tailwind CSS v4 (`@import 'tailwindcss'`), `@theme inline` TRAMA color & font tokens, `[data-theme='light'|'dark']` CSS variables, focus & reduced-motion rules. |
| `frontend/src/theme/theme.js` | `TRAMA_TOKENS` + `createTramaTheme(mode)` MUI v7 theme factory (`shape.borderRadius: 0`, palette, typography, component overrides). |
| `frontend/src/context/ThemeContext.jsx` | Manages `mode` (`light`/`dark`), persists to `localStorage` (`trama-theme-mode`), syncs `<html data-theme>`, wraps app in `StyledEngineProvider enableCssLayer` + `GlobalStyles` + `MuiThemeProvider` + `CssBaseline`. |
| `frontend/src/context/StoreContext.jsx` | Central state for cart, checkout, `ATELIER10` promo, catalog filters, orders, variant stock inventory, audit logs, KPI metrics, and dialogs. |
| `frontend/src/data/catalog.js` | `PRODUCTS`, `SIZES`, `COLOR_HEX`, `NAV_GROUPS`, `PRODUCT_TYPES`, `ADMIN_SECTIONS`, `ORDER_STATUSES`, `UI_CLASSES`, and formatters (`formatMoney`, `formatDate`, `buildSku`). |

### Reusable Primitives (`frontend/src/components/common/`)
- `AppIcon.jsx` — Centralized `@mui/icons-material` Outlined icon mapper (24 icons).
- `BrandLogo.jsx` — Renders `logo-light-trimmed.png` (Light) or `logo-dark-trimmed.png` (Dark), plus `'T'` collapsed sidebar mark.
- `ThemeToggle.jsx` — Pill Light/Dark switch with MUI `LightModeOutlined` / `DarkModeOutlined` icons.
- `FilterSelect.jsx` — Borderless TRAMA-styled MUI `<Select>` with custom `KeyboardArrowDownOutlined` chevron and theme-aware menu.
- `TramaDialog.jsx` — Native `<dialog>` wrapper supporting `center`, `wide`, and slide-over `drawer` modes with focus restoration and backdrop dismiss.
- `ColorSwatch.jsx` — Accessible circular color dot (`44px` hit area, `#8b8276` border, active outer ring).
- `FormField.jsx` — Consistent label + sharp bordered input (`min-h-11`).
- `ProductImage.jsx` — Loads `/trama/{id}.webp` with editorial serif `TRAMA` fallback.
- `StatusBadge.jsx` — Desaturated semantic status pills (`Delivered`, `Shipped`, `Pending`, `Cancelled`, `Low Stock`, `Out of Stock`).
- `TableHead.jsx` — Standard uppercase-free muted table header row (`bg-canvas text-muted`).

### Storefront (`frontend/src/pages/StorefrontPage.jsx` + `ProductsPage.jsx` + `SupportPage.jsx` + `NotFoundPage.jsx` + `src/components/store/`)
- `StorefrontShell.jsx`, `AnnouncementBar.jsx`, `StoreHeader.jsx`, `HeroSection.jsx`, `HomeShowcaseSection.jsx` (4-piece homepage display), `CatalogSection.jsx` (full filterable catalog), `ProductCard.jsx`, `ReviewsSection.jsx`, `StoreFooter.jsx`
- Dedicated Pages: `ProductsPage.jsx` (`/products`, full catalog with group tabs & filters), `SupportPage.jsx` (`/support`, client care channels + inquiry composer for `admindashbord.trama@gmail.com`), `NotFoundPage.jsx` (editorial `404` page for all unlisted routes)
- Interactive Modals/Drawers: `QuickViewModal.jsx`, `CartDrawer.jsx`, `CheckoutModal.jsx`, `OrderConfirmationModal.jsx`, `SearchModal.jsx`, `AccountModal.jsx`, `ReviewModal.jsx`

### Studio Admin (`frontend/src/pages/AdminDashboardPage.jsx` + `src/components/admin/`)
- `AdminLoginGate.jsx` — Quiet-luxury Admin-Only 2FA Sign-In gate (Step 1: `.env` credentials + hidden honeypot + Layer 1 SVG/Turnstile Captcha + progressive ban countdown; Step 2: 6-digit Resend Email OTP verification).
- `AdminSidebar.jsx`, `AdminTopbar.jsx`, `KpiGrid.jsx`, `RevenueChart.jsx`, `AnalyticsBreakdown.jsx`, `OrdersTable.jsx`, `ProductsVariantsGrid.jsx`, `CustomersTable.jsx`, `CouponsSection.jsx`, `AuditLogSection.jsx`, `SettingsSection.jsx`
- Interactive Modals: `ProductEditorModal.jsx` (Add/Edit Product with dual Device Upload OR HTTPS Image URL), `VariantManagerModal.jsx`, `OrderDetailModal.jsx` (full product/price/customer/phone details + Accept/Status/Delete), `AdminUtilityModals.jsx`

### Security Utilities & API (`frontend/src/utils/` & `frontend/src/services/`)
- `utils/deviceId.js` — Stateless, deterministic `generateDeviceId()` (`trama-fp-v2`, omits `devicePixelRatio`/screen dimensions and auto-detects Canvas randomization in Brave/Firefox RFP; **ZERO browser storage**).
- `services/authApi.js` — Auth & security API client (`credentials: 'include'`, attaches fresh `X-Device-Id`, `X-Client-Dwell-Ms`, and `X-Requested-With: TRAMA-Studio`).
- `services/storeApi.js` — Live Phase 2 commerce API client (Products CRUD, binary Image Upload, Guest Checkout, Admin Order Accept/Status/Delete, Analytics Overview, Coupons, Audit Logs).

### Assets
- **Brand Logos (`frontend/src/image/`):** `Logo.Light.png`, `Logo-Dark.png` (originals, 2048×2048), plus `logo-light-trimmed.png` (32 KB, 480×116) & `logo-dark-trimmed.png` (23 KB, 480×116) used in production.
- **Photography (`frontend/public/trama/`):** `campaign.webp`, `blazer.webp`, `knit.webp`, `dress.webp`, `coat.webp` (sourced directly from Figma Make `Q5DO4N1cbFBJv2CB7Tgcy6`).

---

## 3. Solved Technical Pitfalls (Do Not Regress!)
1. **MUI v7 + Tailwind CSS v4 Layer Ordering:**
   - *Symptom:* Tailwind's `@layer base` `input { opacity: 1 }` overrode MUI's `@layer mui` `.MuiSelect-nativeInput { opacity: 0 }`, causing raw values (`"30"`, `"Delivered"`) to overlap behind select labels.
   - *Fix:* `frontend/index.html` declares `<style>@layer theme, base, mui, components, utilities;</style>` immediately followed by `<meta name="emotion-insertion-point" content="" />`, and `ThemeContext.jsx` renders `<GlobalStyles styles="@layer theme, base, mui, components, utilities;" />` inside `<StyledEngineProvider enableCssLayer>`.
2. **MUI `<Select>` inside Native `<dialog>`:**
   - *Symptom:* Portaled MUI menus render behind the browser's `<dialog>` top layer.
   - *Fix:* Pass `MenuProps={{ disablePortal: true }}` (as in `OrderDetailModal.jsx`) with explicit border and theme-aware `boxShadow`.
3. **Native `<select>` Double Arrows:**
   - *Fix:* Use `FilterSelect` (MUI `<Select>`) instead of native `<select>` so dropdown chevrons and popups match TRAMA across Light/Dark themes and all OS/browsers.
4. **Stock Number Input Alignment in `VariantManagerModal.jsx`:**
   - *Symptom:* Reusing `UI_CLASSES.input` (`w-full`) alongside `StatusBadge` inside flex rows caused inconsistent input widths.
   - *Fix:* Use fixed `w-20 shrink-0` instead of `w-full` on inline variant stock inputs.
5. **Logo Padding & Payload Size:**
   - *Symptom:* Original `Logo.Light.png` / `Logo-Dark.png` are 2048×2048 with ~83% transparent padding (~3.6 MB each).
   - *Fix:* Trimmed & resized via high-quality bicubic downsampling to `480×116` (`logo-light-trimmed.png` / `logo-dark-trimmed.png`, ~23–32 KB) while preserving originals untouched.
6. **Windows Node v24 TLS during `npm install`:**
   - *Note:* If `npm install` fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` on this machine, run with `$env:NODE_OPTIONS='--use-system-ca'`.

---

## 4. Changelog & Design Decision Log
- **2026-12-29 — Initial TRAMA Frontend Build (Figma Make Parity):**
  - Implemented full Storefront + Studio Admin in React 19 + Tailwind CSS v4 + MUI v7 matching Figma Make `TRAMA-Fashion-Store`.
  - Verified Light Mode (`#f8f7f4`), Deep Black Dark Mode (`#090909`), Cart -> `ATELIER10` Promo -> Checkout -> `#TR-1049` Order Confirmation -> Admin Overview & Variant Stock sync with zero console/network errors.
- **2026-12-29 — Created TRAMA Frontend Agent, Craft Skill & Memory System:**
  - Established `frontend/AGENTS.md`, `frontend/MEMORY.md`, `.agents/agents/trama-frontend-agent.md`, and `.agents/skills/trama-frontend-craft/` synthesizing anti-AI-slop design craft principles from Hallmark, Unslop, Astryx, Hairline, and 21st.dev Magic MCP.

- **2026-12-29 — Phase 1 Admin 2FA Login Gate & Stateless Device ID:**
  - Added stateless `generateDeviceId()` (`src/utils/deviceId.js`, zero browser storage) and `src/services/authApi.js`.
  - Added TRAMA-styled `AdminLoginGate.jsx` (Step 1 Captcha + Honeypot + Credentials -> Step 2 6-digit Email OTP + live Progressive Ban countdown) gating `AdminDashboardPage.jsx` behind `/api/v1/auth/me` with Sign Out support in `AdminSidebar.jsx`.
  - Fixed `AdminLoginGate.jsx` error persistence: `loadCaptcha({ clearError: false })` preserves visible muted-crimson generic auth error alert while silently refreshing Captcha after failed attempts.
  - Hardened Cloudflare Turnstile React 19 StrictMode lifecycle in `AdminLoginGate.jsx` with proper unmount cleanup, ready/error status indicator, and submit gate until `turnstileToken` is issued.
  - Added `LogoutOutlined`, `RefreshOutlined`, and `ShieldOutlined` icons to `AppIcon.jsx`.
- **2026-12-30 — Phase 2 Full Backend Integration (Orders, Analytics, Product CRUD + Dual Image Upload/URL):**
  - Added `src/services/storeApi.js` and upgraded `StoreContext.jsx` to sync live Products, Orders, Analytics, Coupons, and Security Audit Logs from the backend APIs (with honeypot + dwell-time telemetry on guest checkout).
  - Upgraded `OrdersTable.jsx` and `OrderDetailModal.jsx` to show full product names, unit prices, customer name & phone, plus direct **Accept** (`POST /orders/:id/accept`) and **Delete** (`DELETE /orders/:id` with 2-click confirmation) controls.
  - Added `AnalyticsBreakdown.jsx` (Order Status Breakdown, Top Performing Pieces, and Live Security Shield telemetry) paired with API-driven `KpiGrid.jsx` and `RevenueChart.jsx`.
  - Added `ProductEditorModal.jsx` & upgraded `ProductsVariantsGrid.jsx` for full Product Add / Edit / Delete + Variant Stock sync, featuring a dual **Upload from Device** (magic-byte verified binary upload) OR **Image URL** selector with live `aspect-[4/5]` preview.
  - Stabilized `deviceId.js` (`trama-fp-v2`), added silent refresh in `AdminDashboardPage.jsx`, and added `frontend/vercel.json` security headers (CSP + `X-Frame-Options: DENY`).
- **2026-12-30 — Zero Demo Data Policy, Empty States + Refresh & Multi-Image Color Gallery:**
  - Removed ALL mock/fallback demo products, orders, and coupons from `StoreContext.jsx`, `catalog.js`, and backend auto-seeding (`seed.js` removed).
  - Added reusable `components/common/EmptyState.jsx` with a built-in **Refresh** button across Storefront Catalog, Admin Products, Orders, Customers, Coupons, and Audit Log.
  - Upgraded `ProductEditorModal.jsx` to support up to 30 color-linked images per product (preset or custom color name + hex swatch, multi-file device upload OR HTTPS URL, cover promotion, and per-photo removal).
  - Upgraded `ProductCard.jsx`, `QuickViewModal.jsx`, `CartDrawer.jsx`, `CheckoutModal.jsx`, and `ProductsVariantsGrid.jsx` so clicking any color swatch immediately switches the displayed photograph (with thumbnail angle switching inside `QuickViewModal`).
- **2026-12-31 — Storefront Footer Upgrade, Client Support Page (`/support`) & Editorial 404 Page:**
  - Centralized `TRAMA_CONTACT` (`admindashbord.trama@gmail.com`, `+216 71 842 395`) and `SUPPORT_TOPICS` in `src/data/catalog.js`, and added `mail`, `phone`, `support`, and `copy` icons to `AppIcon.jsx`.
  - Upgraded `StoreContext.jsx` and `App.jsx` with History API + hash routing (`store`, `support`, `admin`, `not-found`) and added SPA catch-all rewrite in `frontend/vercel.json`.
  - Upgraded `StoreFooter.jsx` into a 3-column architectural `bg-paper` footer featuring `admindashbord.trama@gmail.com`, `+216 71 842 395`, the `/support` Contact Support Team link, collection navigation, and Studio Admin entry.
  - Added shared `components/store/StorefrontShell.jsx`, `pages/SupportPage.jsx` (direct contact ledger with copy action + inquiry composer generating a pre-filled `mailto:` / copyable message), and `pages/NotFoundPage.jsx` (monumental `Cormorant Garamond` `404` layout with requested path readout and Return to Collection / Contact Support actions).
  - Enforced **URL-only Studio Admin entry**: removed all public "Studio admin" buttons from `AnnouncementBar.jsx`, `StoreHeader.jsx`, `StoreFooter.jsx`, and `AccountModal.jsx` (and neutralised copy in `OrderConfirmationModal.jsx`); Studio Admin is entered strictly via `/studio` or `/#studio` as documented in `README.md`.
- **2026-12-31 — Dedicated All-Products Page (`/products`), 4-Piece Homepage Showcase & Admin 4-Slot Selector:**
  - Added `pages/ProductsPage.jsx` (`/products` / `/collection`) displaying the entire catalog with group tabs, filters, sorting, and search, linked from `StoreHeader.jsx`, `HeroSection.jsx`, `HomeShowcaseSection.jsx`, `SearchModal.jsx`, and `StoreFooter.jsx`.
  - Added `components/store/HomeShowcaseSection.jsx` on `StorefrontPage.jsx` strictly limiting the homepage display to **4 pieces**: shows Admin-pinned slots (`featuredOrder` 1..4) first and automatically fills remaining slots (or all 4 when none pinned) with the latest uploaded pieces (`createdAt DESC`), paired with `"Explore All Pieces"` CTA to `/products`.
  - Upgraded `components/admin/ProductsVariantsGrid.jsx` with a live **Homepage 4-Piece Display** curation panel (`Auto · Latest 4` / `Hybrid` / `Curated · 4 / 4`) supporting Pin/Unpin, Left/Right slot reordering, 1-click slot replacement (`01`..`04`), and `"Reset to Auto (Latest 4)"`, wired to `PUT /api/v1/products/featured` via `storeApi.js` and `StoreContext.jsx`.
- **2026-12-30 — Customer Reviews Showcase & Admin 3-Slot Curation Workspace:**
  - Added `components/store/ReviewsSection.jsx` (`Worn & Considered`, displays up to 3 Admin-curated featured reviews + `Write a review` CTA + zero-demo empty state) and `components/store/ReviewModal.jsx` (1–5 star rating, name, optional city/garment selector using `FilterSelect` with `disablePortal`, comment, hidden `website` honeypot & dwell-time telemetry).
  - Added `Reviews` scroll anchor in `StoreHeader.jsx` (desktop + mobile) and mounted `ReviewsSection` + `ReviewModal` in `StorefrontPage.jsx`.
  - Added Studio Admin `Reviews` section (`components/admin/ReviewsSection.jsx` + `ADMIN_SECTIONS` entry) with a live **Storefront Showcase (0–3 slots)** panel supporting one-click feature/remove, left/right slot reordering, direct slot replacement when 3/3 are full, rating/visibility/search filtering, and 2-click deletion.
  - Upgraded `AppIcon.jsx` (`star`, `starOutline`, `arrowLeft`, `arrowRight`), `FormField.jsx` (controlled `value`/`onChange`/`placeholder`), and `FilterSelect.jsx` (`disablePortal`, `bordered`).
  - Updated `AdminLoginGate.jsx` to display an opt-in Step-2 `Portfolio Demo · 2FA Code` card with a one-click `Fill code` helper strictly when the backend returns `demoOtpPreview` (`PORTFOLIO_DEMO_OTP_PREVIEW=true`).

---

## 5. Planned Next Updates (Backlog Notes)
- Connect Storefront & Studio Admin to real `backend/` API endpoints (replacing demo `StoreContext` state).
- Add real server-enforced Admin authentication & RBAC route protection before exposing Studio Admin in production.
- Expand product gallery (multi-angle photography per color variant) and dedicated Product Detail Page (`/product/:slug`) if routing is upgraded to React Router.
