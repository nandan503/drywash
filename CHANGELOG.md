# Changelog

All notable changes to **DRY WASH** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.0.0] — 2026-12-26

Complete frontend redesign and platform documentation release (`package.json` & `frontend/package.json` version `2.0.0`, core redesign commit `f31f542`).

### Added
- **React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui SPA (`frontend/`):** Modular client app compiled to `frontend/dist/` and served directly by Flask with SSR metadata fallback (`<title>`, meta tags, JSON-LD, `<noscript>` block).
- **Sanzo Wada color system (`DESIGN.md`, `frontend/src/index.css`):** Light mode (Washi Paper `#f5f4f0`, Pure Washi `#fbfaf7`, Neutral Gray mist `#e4ecea` / `#b5d1cc`, Deep Indigo `#051230`, Cerulean Blue `#0093a5` / `#006d7a`, Salvia Blue `#97acc8`, Glaucous Green `#b4cdc2` / `#112f2c`, Ivory Buff `#ebd3a2`, English Red `#d96629` / Madder Brown `#762c19`) and Dark mode (`#050c1d` / `#0d182e`).
- **Self-hosted typography:** `Anybody` condensed display font and `Public Sans` UI font bundled via `/fonts/font.css` (with `OFL.txt`) and served directly by Flask (`/fonts/<path:filename>`).
- **Japanese *hanko* seal brand mark & PWA icons:** Vector SVGs (`logo.svg`, `logo-dark.svg`, `favicon.svg`) and Chrome-rendered PNG icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) synced across `frontend/public/images/` and `static/images/`.
- **8 editorial service/shop photos:** Added bespoke photography under `frontend/public/images/` and `static/images/`.
- **Database migration `003_update_service_images`:** Automatically upgrades legacy `/static/images/%.svg` service image rows to `/images/*.jpg`.
- **Public metadata API (`GET /api/public/meta`):** Exposes official business details, dynamic `tax_rate_percent`, CSRF token, and active session summary to the SPA.
- **Documentation suite:** Added `DESIGN.md`, `CHANGELOG.md`, `SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, and `docs/RELEASES.md`; updated `README.md` and `docs/API.md`.
- **Stitch reference:** Synced Sanzo Wada `DESIGN.md`, `logo.svg`, and 6 restyled 1440px desktop screens (`projects/12077352228591493406`).

### Changed
- **Home opening & layout (`HomePage.tsx`):** Rebuilt using the Taste Skill `salon` asymmetric opening plus 8 alternating-ground sections, interactive 7-stage process explorer, live rates list, active coupon band, factual care standards, Sector 107 shop map, and quick Booking ID tracker.
- **Marketing, customer, and operations pages:** Restyled `Layout.tsx`, `StatusBadge.tsx`, `AboutPage.tsx`, `ServicesPricingPage.tsx`, `ContactFaqsPage.tsx`, `BookPickupPage.tsx`, `TrackOrderPage.tsx`, `AccountPages.tsx`, `OwnerRegisterPage.tsx`, `AdminLoginPage.tsx`, `AdminDashboardPage.tsx`, and printable `templates/invoice.html` to Sanzo Wada tokens and plain B2 English action labels.
- **UI primitives:** Aligned `button.tsx`, `badge.tsx`, `controls.tsx`, `input.tsx`, `accordion.tsx`, and `dialog.tsx` to flat WCAG AA mineral contrast with zero neon glow.
- **PWA manifest (`static/manifest.webmanifest`):** Updated theme/background color to `#051230` and icon paths to `/images/*`.
- **Repository hygiene (`.gitignore`):** Ignored local inspection scratch output (`.taste-skill/`) and local skill cache (`.agents/`).

### Removed
- Removed fabricated customer testimonials and invented `4.9 / 5` rating copy from the landing page.
- Removed legacy neon cyan/navy gradients, eyebrow kickers, `01/02` numbering badges, and hype copy across `frontend/src/` and `templates/invoice.html`.

### Fixed
- Added Flask `/fonts/<path:filename>` route in `dry_wash/__init__.py` so self-hosted `/fonts/font.css` serves `200 OK` (`text/css; charset=utf-8`) instead of falling back to `text/html`.

---

## [1.0.0] — 2026-12-09

Initial full-stack release (commit `b1bb4e5`).

### Added
- Flask REST/SSE backend (`dry_wash/`) with dual SQLite (dev) and PostgreSQL (`psycopg2-binary`, prod) adapter and migrations `001_initial_schema` & `002_seed_catalog_and_settings`.
- Official DRY WASH business configuration, 8 seeded services, and 2 coupons (`DRYWASH15`, `AQUA20`) with zero fake bookings or hardcoded admin passwords.
- One-time `SUPER_ADMIN` owner initialization (`/owner/register`) permanently locked with HTTP `403` once set.
- Argon2id password hashing, RBAC (`SUPER_ADMIN`, `ADMIN`, `STAFF`, `CUSTOMER`), `HttpOnly`/`SameSite=Lax` sessions, CSRF (`X-CSRF-Token`), and `Flask-Limiter` rate limits.
- Pure-Python ISO QR Code SVG generator (`dry_wash/qr.py`) for UPI payments and printable digital GST invoices (`/invoice/<booking_id>`).
- 7-stage live order tracking via SSE (`/api/track/stream/<booking_id>`) with polling fallback and policy-enforced cancellation (`Booking Received` / `Pickup Scheduled`).
- Customer portal, Admin Operations Dashboard, PWA manifest/service worker (`sw.js`), static exporter (`scripts/export_static_frontend.py`), `Procfile`, `.env.example`, and end-to-end `pytest` suite (`tests/test_app.py`).
