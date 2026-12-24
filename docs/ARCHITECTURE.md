# 🏗️ Architecture — Jagannath Hora Web

## System overview

```
┌───────────────────────────── BROWSER ─────────────────────────────┐
│  Next.js 16 (static export) + React 19 + TypeScript + Tailwind v3 │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────────────────────┐ │
│  │  Pages   │  │  Components  │  │  lib/vedic calculation engine │ │
│  │ (9 routes)  │ (charts/forms) │  │  astronomy-engine (WASM-free) │ │
│  └──────────┘  └──────────────┘  └──────────────────────────────┘ │
│  lib/providers (state + localStorage) · lib/i18n · SW (offline)    │
└──────────────────────────────┬───────────────────────────────────┘
                               │ optional (frontend works standalone)
┌──────────────────────────────▼───────────────────────────────────┐
│  FastAPI backend (backend/python/main.py) — mirrors TS engine     │
│  /charts · /dashas · /panchang · /muhurta · /matching ·           │
│  /yogas · /varshaphala · /atlas                                   │
└──────────────────────────────────────────────────────────────────┘
```

The frontend is **fully self-contained**: every calculation runs client-side with
`astronomy-engine`. No server, database, or API key is required. The Python backend
exists for developers/integrations and mirrors the same algorithms.

## Frontend routes

| Route | Module |
|---|---|
| `/` | Dashboard: birth form + lagna chart + panchang + saved charts |
| `/charts` | Full chart: 16 vargas, planets, yogas, shadbala, aspects, ashtakavarga, Jaimini, KP |
| `/dashas` | Vimshottari / Ashtottari / Yogini / Chara timelines |
| `/panchang` | Daily · monthly calendar · festival dates |
| `/matching` | Ashta-koota Kundali Milan + Mangal dosha |
| `/transit` | Current gochara vs natal houses |
| `/muhurta` | Auspicious-day search + lagna windows + moment check |
| `/varshaphala` | Tajika solar-return annual chart + Mudda dasha |
| `/learn` | Educational cards |

## Calculation engine (`lib/vedic/`)

| File | Responsibility |
|---|---|
| `astronomy.ts` | UTC/JD, Lahiri/KP/custom ayanamsa, sidereal longitudes, lagna |
| `chart.ts` | Shodasha varga (D1–D60) occupancy |
| `dasha.ts` | Vimshottari, Ashtottari, Yogini, Chara (Jaimini) |
| `panchang.ts` | Tithi/nakshatra/yoga/karana/vaara + NOAA sunrise/sunset + month grid |
| `festivals.ts` | Hindu festival dates by tithi + Sun-sign rules |
| `yogas.ts` | 9 classical yogas/afflictions |
| `shadbala.ts` | Simplified 7-component strength score |
| `aspects.ts` | Parashari graha-drishti + Jaimini rashi-drishti |
| `ashtakavarga.ts` | BPHS Bhinnashtakavarga tables + Sarvashtakavarga (Σ = 337) |
| `matching.ts` | Ashta-koota + Mangal dosha |
| `muhurta.ts` | Day scoring + lagna-window search |
| `varshaphala.ts` | Solar-return search (bisection) + Muntha/Varshesh/Mudda |
| `jaimini.ts` / `kp.ts` | Chara karakas / KP sub-lords |
| `index.ts` | `generateKundali()` orchestrator + `Kundali` type |

## State & persistence

`lib/providers.tsx` — `AppProvider` holds the active birth + computed `Kundali`
(computed in a deferred tick with a loader flag) and persists the birth plus a
50-entry saved-charts list to `localStorage`. `LanguageProvider` serves `lib/i18n.ts`
dictionaries (en/hi/ta/te).

## Offline (PWA)

`public/manifest.webmanifest` + `public/icon.svg` + `public/sw.js` (cache-first,
same-origin GET). Registered by `components/ServiceWorkerRegister.tsx`. Because the
app is a static export with client-side calculation, cached pages remain fully
functional offline.

## Backend

Single-file FastAPI app (`backend/python/main.py`, ~1000 lines): same math as the
TS engine (verified cross-checked: ayanamsa, lagna, signs identical). See
`docs/API.md`. No database; stateless.
