# 🚀 Deployment Guide

## Frontend (static — recommended: Vercel)

`next.config.js` uses `output: 'export'`, so the app builds to fully static HTML:

```bash
npm install
npm run build        # emits to ./build (distDir)
```

- **Vercel**: import the repo; framework preset Next.js. Set Output Directory to
  `build`. No serverless functions needed. Free tier suffices.
- Any static host works too (`build/` → Netlify, GitHub Pages, S3+CloudFront).
- `npm start` (next start) does **not** apply to static exports — serve `build/`
  or use `npm run dev` for development.

## Backend (optional — recommended: Railway/Render)

```bash
pip install -r backend/python/requirements.txt
cd backend/python
uvicorn main:app --host 0.0.0.0 --port 8000
```

Stateless, no database. CORS is open (`*`) for the demo frontend; restrict
`allow_origins` in production. Health check: `GET /`.

## PWA / offline

The static export already ships `manifest.webmanifest`, `icon.svg`, and `sw.js`;
after first load, cached routes + the client-side engine work offline. For
installability prompts on Android, add 192/512px PNG icons and reference them in
the manifest (SVG alone is not installable).

## Environments

| Var | Purpose |
|---|---|
| `NEXT_TURBOPACK=0` (`.env.local`) | Build uses webpack (current default) |

No secrets required. Analytics/monitoring hooks (DataDog etc. in the wiki) are
out of scope for the free-tier setup; Vercel Analytics can be dropped in later.
