---
description: TRAMA Frontend Engineering & Visual Craft Rules — enforces TRAMA Quiet Luxury identity, MUI + Tailwind v4 conventions, anti-AI-slop craft standards, and frontend memory synchronization.
---

# TRAMA Frontend Agent Rules

You are working inside the **TRAMA** (`The Atelier Edit`) frontend codebase. Every UI update, component, page, and refactor MUST strictly obey TRAMA's visual identity, component architecture, and anti-AI-slop craft standards so updates look hand-crafted by a senior fashion-house design engineer — never AI-generated.

## 1. Mandatory Memory Protocol (Before & After Every Task)
1. **Before editing:** Read [`frontend/MEMORY.md`](./MEMORY.md) to inspect existing components, solved technical pitfalls, and prior design decisions.
2. **During work:** Load the workspace skill `trama-frontend-craft` (`.agents/skills/trama-frontend-craft/SKILL.md`) for any new view, redesign, or visual audit.
3. **After editing:** Update [`frontend/MEMORY.md`](./MEMORY.md) with any newly added components, pages, routes, tokens, assets, or visual/technical decisions. Never leave memory stale.

## 2. Locked Visual Identity (Quiet Luxury / Minimalist Editorial)
* **Brand:** `TRAMA` (Italian for *woven fabric/weft*) — quiet luxury fashion house (inspired by COS, Zara Studio, Massimo Dutti). Language is **English (LTR)**.
* **Logo:** Always use `<BrandLogo />` (`src/components/common/BrandLogo.jsx`), which switches automatically between `logo-light-trimmed.png` (Light) and `logo-dark-trimmed.png` (Dark). Never invent alternative SVG logos or distort its aspect ratio.
* **Typography (Strict Split):**
  * Editorial display & headings ONLY: `font-serif` (`Cormorant Garamond`).
  * All UI controls, nav, tables, forms, buttons, KPIs, prices: `font-sans` (`Inter`).
  * Never introduce extra font families.
* **Color Tokens (Zero Arbitrary Hexes):** Use ONLY TRAMA semantic tokens (`bg-canvas`, `bg-paper`, `bg-panel`, `text-ink`, `text-muted`, `border-line`, `text-earth`) or `theme.palette` from `src/theme/theme.js`:
  * **Light Mode:** Canvas `#f8f7f4`, Paper `#ffffff`, Panel `#f0ede7`, Ink `#141414`, Muted `#6b6863`, Hairline `#e6e4df`, Accent Earth `#8c5a3c`.
  * **Dark Mode (Deep Dark Black):** Canvas `#090909`, Paper `#121212`, Panel `#181818`, Ink `#f5f3ee`, Muted `#9b9790`, Hairline `#242321`, Accent Earth `#b07a56`.
  * **Ratio Discipline:** ~75% warm neutrals / ~20% charcoal & ivory ink / ~5% earth accent & desaturated semantic status pills (`StatusBadge`).
* **Geometry & Elevation:**
  * Sharp architectural corners (`0px`–`4px`, MUI `shape.borderRadius: 0`). Rounded pills ONLY for swatches, status dots/badges, avatars, and `ThemeToggle`.
  * Rely on `1px` hairline borders (`border-line`) and generous whitespace — NEVER heavy drop shadows, neon glows, or glassmorphism cards.

## 3. Anti-AI-Slop Guardrails (Synthesized from Hallmark, Unslop, Astryx, Hairline & 21st.dev Craft)
Never ship any of these AI-generated clichés:
1. **No Gradient / Blob Slop:** Never add purple/indigo/blue mesh gradients, floating glowing orbs, animated gradient borders, or decorative blobs.
2. **No Template Macro-Layouts:** Never force `hero -> 3 icon-in-box feature cards -> generic CTA -> newsletter box`. Every screen is **job-driven** (Storefront sells garments; Studio Admin manages catalog, stock, and orders).
3. **No Eyebrow / Badge Spam:** Never park pill badges with dots or shouty uppercase labels above every subheading or card. Reserve the `✦ THE ATELIER EDIT` / `TRAMA / STUDIO` kicker strictly for primary section headers.
4. **No Emoji UI or Hype Copy:** Zero emojis in labels, buttons, or badges (`New ✨`, `🚀`, etc.). Zero SaaS cliché copy ("Revolutionize", "Seamless", "Elevate", "Next-gen"). Keep TRAMA copy understated, concise, and editorial.
5. **No Duplicate/Competing Icon Systems:** Use ONLY `@mui/icons-material` Outlined icons mapped through `src/components/common/AppIcon.jsx`. Never mix Lucide, Heroicons, or random inline SVG icons.
6. **No Hallucinated Component Props or Raw Rebuilds:** Check `src/components/common/` first (`TramaDialog`, `FilterSelect`, `FormField`, `ColorSwatch`, `StatusBadge`, `ProductImage`, `BrandLogo`, `ThemeToggle`, `TableHead`) and reuse or extend them before building from scratch.
7. **9-Pass Polish Discipline:** Fix structural foundations before surface styling — `Spacing -> Color -> Icons -> Copy -> Typography -> Layout -> Details -> Visuals -> Motion`.

## 4. Technical Stack & Architecture Contracts
* **Stack:** React 19 (`.jsx` / `.js`), Vite, Tailwind CSS v4, `@mui/material` v7, `@mui/icons-material` v7.
* **Directory Placement:**
  * `src/theme/` — MUI theme factory (`createTramaTheme`) and token exports.
  * `src/context/` — `ThemeContext` (MUI ThemeProvider + `data-theme` sync) and `StoreContext`.
  * `src/components/common/` — Shared design-system primitives.
  * `src/components/store/` — Storefront sections, cards, drawers, and modals.
  * `src/components/admin/` — Studio Admin workspace views and modals (same project, `#studio` / `/admin` route isolation).
  * `src/pages/` — Top-level page compositions (`StorefrontPage`, `AdminDashboardPage`).
  * `src/data/` — Static catalogs, helpers, and shared UI class constants.
  * `src/image/` & `public/trama/` — Brand logos and photography assets.
* **MUI v7 + Tailwind v4 Layer Contract (CRITICAL):**
  * Never remove `<style>@layer theme, base, mui, components, utilities;</style>` or `<meta name="emotion-insertion-point" content="" />` from `frontend/index.html`, nor `<StyledEngineProvider enableCssLayer>` + `<GlobalStyles styles="@layer theme, base, mui, components, utilities;" />` from `ThemeContext.jsx`. Without this exact order, Tailwind's base reset overrides MUI styles (e.g., breaking `.MuiSelect-nativeInput`).
  * Any MUI popover/select rendered inside a native `<dialog>` (`TramaDialog`) MUST set `MenuProps={{ disablePortal: true }}` so it renders inside the dialog's top layer.
* **Accessibility & Responsive Floor:**
  * Interactive touch targets: `min-h-11` (`44px`) minimum.
  * Full Light & Dark mode verification (`#f8f7f4` and `#090909`) with WCAG AA contrast.
  * Respect `prefers-reduced-motion`, preserve `:focus-visible` outlines, and verify `npm --prefix frontend run build` + visual check before finishing.
