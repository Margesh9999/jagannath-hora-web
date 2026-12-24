# 🎨 Design System — Pastel Vedic Theme

## Palette (see `tailwind.config.ts`)

| Token | Meaning | Usage |
|---|---|---|
| `saffron` | Marigold/sacred fire | Primary buttons, active nav, highlights |
| `lotus` | Lotus pink | Secondary accents, gradients |
| `sacred-blue` | Peacock blue | Footer, info surfaces |
| `turmeric` | Festival yellow | Warnings, mid-strength states |
| `mint` | Tulsi green | Success, strong states |
| `lavender` | Dusk purple | Matching module accents |
| `vedic-dark / vedic-gray / vedic-light` | Ink scale | Text + backgrounds |
| `planet.*` | Per-graha colors | Dasha timeline bars |

Backgrounds stay near-white (`#FFFDF5`-style) with soft 2px colored borders —
readable in bright daylight, printable without ink waste.

## Components

- `.vedic-card` — white rounded-2xl card, saffron border, soft shadow.
- `.vedic-btn / .vedic-btn-primary` — pill buttons, saffron fill for primary.
- `.form-input / .form-label` — bordered inputs with vedic-dark labels.
- `.no-print` — hidden in print; `globals.css` `@media print` strips nav,
  footer, and buttons so **Print → Save as PDF** yields a clean kundali report
  (the Charts page has a 🖨️ PDF button wired to `window.print()`).

## Charts

`ChartRenderer` draws North Indian (diamond, house-numbered) and South Indian
(4×4 fixed-sign grid) SVG charts; varga charts always render South-style.
Planets shown as classical glyphs (☉ ☽ ♂ ☿ ♃ ♀ ♄ ☊ ☋, Lagna = L).

## Conventions

- Emoji section markers (🪐 ⏳ 📅 💕 ⏰ 🎂) double as visual anchors across languages.
- All user-facing module names go through `t(key)` (`lib/i18n.ts`); charts keep
  Sanskrit planet/sign names in Latin script for cross-language consistency.
- Mobile-first: grids collapse 3→1 columns; nav becomes a horizontal scroll row.
- Accessibility: labeled form controls, keyboard-focusable buttons, semantic tables.
