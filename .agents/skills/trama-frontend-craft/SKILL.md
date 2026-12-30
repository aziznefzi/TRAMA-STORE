---
name: trama-frontend-craft
description: >-
  TRAMA Frontend Design-Engineering & Anti-AI-Slop Craft Skill. Use whenever designing,
  building, updating, auditing, or refactoring any frontend page, section, modal, or
  component in the TRAMA Fashion Store or Studio Admin so every update strictly obeys
  TRAMA's Quiet Luxury visual identity and reads as hand-crafted rather than AI-generated.
---

# TRAMA Frontend Craft & Anti-AI-Slop Workflow

This skill combines **TRAMA's locked Quiet Luxury identity** with the best anti-AI-slop design-engineering disciplines distilled from **Hallmark** (`nutlope/hallmark`), **Unslop** (`heydamir/unslop`), **Astryx** (`astryx.atmeta.com`), **Hairline** (`hairline.lucasmarkes.com`), and **21st.dev Magic MCP** (`21st-dev/magic-mcp`).

## Required Reading Before Any Edit
1. Read [`frontend/MEMORY.md`](../../../frontend/MEMORY.md) to verify existing components, solved CSS/MUI pitfalls, and current design decisions.
2. Check [`references/design-tokens.md`](./references/design-tokens.md) for exact Light/Dark palette tokens, typography, and component reuse map.
3. Check [`references/anti-slop-playbook.md`](./references/anti-slop-playbook.md) for the full anti-AI-slop checklist and 9-pass refactoring sequence.

---

## Mandatory 4-Step Workflow

### Step 1: Audit & Domain Anchor (Before Touching Code)
- **If modifying an existing screen:** Run a concise **Slop Audit** first — identify redundant wrappers, inconsistent spacing, generic copy, unaligned controls, or dark-mode contrast drift.
- **If building a new screen or feature:** Write a 5-line **TRAMA Creative Direction** anchored to the user's real job on that screen (never a generic SaaS template):
  - *Job:* What exact task is the shopper or studio admin completing?
  - *Hierarchy:* What single element dominates the viewport?
  - *Restraint:* What decorative clutter will we explicitly leave out?
  - *Reuse:* Which existing `src/components/common/` primitives will compose this view?
  - *Dual-Theme Check:* How do surfaces step from `bg-canvas` -> `bg-paper` -> `bg-panel` in both `#f8f7f4` (Light) and `#090909` (Dark)?

### Step 2: Compose From Existing Primitives (Astryx & 21st.dev Discipline)
- Inspect `frontend/src/components/common/` and `frontend/src/theme/theme.js` BEFORE writing markup.
- Reuse `AppIcon` (`@mui/icons-material` Outlined only), `BrandLogo`, `ThemeToggle`, `FilterSelect`, `TramaDialog`, `FormField`, `ColorSwatch`, `StatusBadge`, `ProductImage`, and `TableHead`.
- Keep all styling strictly on TRAMA tokens (`bg-canvas`, `bg-paper`, `bg-panel`, `text-ink`, `text-muted`, `border-line`, `text-earth`) or MUI `theme.palette`. Never hardcode random Tailwind colors (`bg-zinc-900`, `text-indigo-500`, `bg-purple-600`, etc.).

### Step 3: Execute the 9-Pass Craft Sequence (Unslop Order)
Apply changes in this exact structural-to-surface order so polish never masks weak structure:
1. **Spacing:** Generous atelier breathing room; consistent vertical/horizontal rhythm (`gap-4`/`gap-5`, `p-5`/`p-8`).
2. **Color:** Strict 75% warm neutrals / 20% charcoal-or-ivory ink / 5% earth accent (`#8c5a3c` / `#b07a56`) & desaturated semantic status pills.
3. **Icons:** Uniform `@mui/icons-material` Outlined stroke weight through `AppIcon`; zero decorative icon-in-tinted-box grids; zero emojis.
4. **Copy:** Quiet, direct, honest fashion/atelier English (write copy BEFORE finalizing typography scale so headline length dictates scale).
5. **Typography:** `Cormorant Garamond` strictly for display/section headings with tight display tracking (`tracking-[-.045em]`); `Inter` strictly for UI, forms, tables, and currency.
6. **Layout:** Job-driven grid/flex alignment; `1px` hairline borders (`border-line`) instead of card shadows; mobile-first responsive breakpoints.
7. **Details:** Crisp `:focus-visible` rings, disabled strikethrough states, graceful empty/loading states, `min-h-11` (`44px`) touch targets, and `disablePortal: true` for MUI menus inside `<dialog>`.
8. **Visuals:** Real photography (`aspect-[4/5]` portrait cards, `object-cover object-top`), hairline geometric dividers (`h-px`), and minimal monochrome/earth data charts — never abstract AI blobs.
9. **Motion:** Restrained transitions (`duration-500` image zoom, subtle hover opacity/color shifts) respecting `prefers-reduced-motion`.

### Step 4: Hallmark Quality Gate, Verification & Memory Update
1. Run `npm --prefix frontend run build` and confirm zero build errors.
2. Visually verify BOTH **Light Mode (`#f8f7f4`)** and **Deep Black Dark Mode (`#090909`)** across affected Storefront and Studio Admin views (confirm zero console errors, zero broken images, crisp contrast, clean dropdowns, and balanced alignment).
3. Update [`frontend/MEMORY.md`](../../../frontend/MEMORY.md) with any new components, routes, tokens, or design/technical decisions.
