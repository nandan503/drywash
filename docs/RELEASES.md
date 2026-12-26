# Release Process & `v2.0.0` Release Notes

---

## Current Release — `v2.0.0` (2026-12-26)

### Highlights
- **Frontend Redesign (React 19 + Vite + Tailwind CSS v4 + shadcn/ui):** Full SPA under `frontend/` compiled to `frontend/dist/` and served by Flask with SSR metadata fallback and zero fake customer bookings or testimonials.
- **Sanzo Wada Color System & Typography:** *A Dictionary of Color Combinations* (Plate #139 + #1/#7/#11) across light and dark modes, self-hosted `Anybody` + `Public Sans` served at `/fonts/font.css`, and Taste Skill `salon` editorial opening.
- **Custom Japanese *Hanko* Seal Mark:** Vector SVGs (`logo.svg`, `logo-dark.svg`, `favicon.svg`) and crisp PNG PWA icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) plus 8 service/shop photos.
- **Backend & Invoice Updates:** Added `/fonts/<path:filename>` static route, `/api/public/meta`, migration `003_update_service_images`, and Sanzo Wada printable GST invoice template.
- **Documentation Suite:** Added `DESIGN.md`, `CHANGELOG.md`, `SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, `docs/RELEASES.md`, and updated `README.md` + `docs/API.md`.

### Upgrade Notes (`v1.0.0` → `v2.0.0`)
1. Existing SQLite or PostgreSQL databases migrate automatically on startup (`003_update_service_images` updates legacy SVG service image paths to `/images/*.jpg`).
2. `frontend/dist/` is included in the repository so Flask Python deployments (such as Render) serve the SPA immediately without requiring a separate Node build step.
3. Ensure `SECRET_KEY`, `DATABASE_URL`, and `SESSION_COOKIE_SECURE=true` are configured in production HTTPS environments (see [DEPLOYMENT.md](./DEPLOYMENT.md)).

### Known Notes
- Vite emits a non-blocking chunk-size warning due to Recharts in the admin dashboard bundle.
- `Spline Sans Mono` is loaded from Google Fonts when external internet access is available; offline/restricted environments fall back cleanly to the system monospace font.
- Automated SMTP email, WhatsApp Cloud API, and live gateway settlement remain gated on external credentials in `.env`.

### Verification Summary
- `cd frontend && ./node_modules/.bin/tsc --noEmit && npm run build` — passed (`vite v6.4.6`, built in `1.82s`).
- `/usr/local/bin/python3 -m pytest -v` — `3 passed`.
- Live browser check at `http://localhost:5000/` — HTTP `200` on `/` and `/fonts/font.css` (`text/css; charset=utf-8`), zero console errors, light/dark toggle verified, zero horizontal overflow at `390×844`.

### Publish on GitHub Releases
After pushing tag `v2.0.0`:
- Open `https://github.com/nandan503/drywash.in/releases/new?tag=v2.0.0`
- Set release title to **`DRY WASH v2.0.0`**
- Paste the `v2.0.0` Highlights / Upgrade Notes / Known Notes above (or from `CHANGELOG.md`) and publish.

---

## Standard Release Checklist

1. Confirm `VERSION`, `package.json`, and `frontend/package.json` share the same SemVer string.
2. Update `CHANGELOG.md` and `docs/RELEASES.md` with the exact date, highlights, and upgrade notes.
3. Rebuild frontend if `frontend/` changed: `cd frontend && ./node_modules/.bin/tsc --noEmit && npm run build`.
4. Run full backend test suite: `python3 -m pytest -v`.
5. Run secret/size hygiene checks (no `.env`, `*.db`, `node_modules`, or large caches staged).
6. Commit release changes on `main`, create an annotated tag (`git tag -a vX.Y.Z -m "DRY WASH vX.Y.Z"`), and push both (`git push origin main vX.Y.Z`).
7. Verify tag on remote (`git ls-remote --tags origin`) and publish the matching GitHub Release.
