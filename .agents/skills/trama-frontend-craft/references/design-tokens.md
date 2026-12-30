# TRAMA Design Tokens & Component Reuse Reference

## Color Tokens (`src/index.css` & `src/theme/theme.js`)

| Role | Tailwind Utility | CSS Variable | Light Mode | Dark Mode |
| :--- | :--- | :--- | :--- | :--- |
| Page Canvas | `bg-canvas` / `text-canvas` | `--trama-canvas` | `#f8f7f4` | `#090909` |
| Card / Surface / Modal | `bg-paper` | `--trama-paper` | `#ffffff` | `#121212` |
| Subtle Panel / Hover / Summary | `bg-panel` | `--trama-panel` | `#f0ede7` | `#181818` |
| Primary Text & Primary CTA | `text-ink` / `bg-ink` | `--trama-ink` | `#141414` | `#f5f3ee` |
| Secondary / Helper Text | `text-muted` | `--trama-muted` | `#6b6863` | `#9b9790` |
| 1px Hairline Border / Divider | `border-line` / `divide-line` | `--trama-line` | `#e6e4df` | `#242321` |
| Signature Brand Accent | `text-earth` / `accent-earth` | `--trama-earth` | `#8c5a3c` | `#b07a56` |

## Semantic Status Pills (`StatusBadge.jsx`)
- **Delivered:** `bg-[#e1ece3] text-[#31513a]`
- **Shipped:** `bg-[#e1e8ef] text-[#314a62]`
- **Pending / Low Stock:** `bg-[#f2e8d5] text-[#694718]`
- **Cancelled / Out of Stock:** `bg-[#f2e0de] text-[#783d37]`

## Typography
- **Display / Headings:** `font-serif` → `'Cormorant Garamond', Georgia, serif`
- **UI / Body / Prices / Tables:** `font-sans` → `'Inter', sans-serif`

## Standard Reusable Class Constants (`src/data/catalog.js` → `UI_CLASSES`)
- **Primary Button:** `bg-ink text-canvas min-h-12 px-6 text-sm font-medium hover:opacity-85 disabled:opacity-40`
- **Outline Button:** `border border-line bg-paper text-ink min-h-11 px-4 text-sm hover:border-muted`
- **Icon Button:** `size-11 shrink-0 text-ink hover:bg-panel`
- **Form Input:** `min-h-11 w-full border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted`

## Existing Common Primitives (Always Reuse First)
- `AppIcon` (`src/components/common/AppIcon.jsx`) — `@mui/icons-material` Outlined icons
- `BrandLogo` (`src/components/common/BrandLogo.jsx`) — auto Light/Dark trimmed TRAMA wordmark
- `ThemeToggle` (`src/components/common/ThemeToggle.jsx`) — Light/Dark mode switch
- `FilterSelect` (`src/components/common/FilterSelect.jsx`) — TRAMA-styled MUI `<Select>`
- `TramaDialog` (`src/components/common/TramaDialog.jsx`) — `center` | `wide` | `drawer` dialogs
- `FormField` (`src/components/common/FormField.jsx`) — labeled inputs
- `ColorSwatch` (`src/components/common/ColorSwatch.jsx`) — circular fabric swatches
- `ProductImage` (`src/components/common/ProductImage.jsx`) — image loader with serif fallback
- `StatusBadge` (`src/components/common/StatusBadge.jsx`) — editorial status pills
- `TableHead` (`src/components/common/TableHead.jsx`) — consistent studio table headers
