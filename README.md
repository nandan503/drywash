# DRY WASH — Laundry Management & Online Booking Platform

A full-stack, multi-role, PWA-installable laundry platform built for **DRY WASH** (*Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India*).

The v2 frontend is built with **React 19, Vite, TypeScript, Tailwind CSS v4, and shadcn/ui**, styled using **Sanzo Wada's *A Dictionary of Color Combinations*** (*Plate #139* paired with *#1, #7, #11*), self-hosted **Anybody** + **Public Sans** typography, an asymmetric editorial opening (`salon` draw), and a custom Japanese *hanko* D/W seal logo. Flask serves both the REST/SSE API and the compiled SPA (`frontend/dist/`).

---

## Official Business Details

- **Business Name:** DRY WASH
- **Owner:** Himanshu Yadav (`SUPER_ADMIN`)
- **Email:** `nandanhimanshu89@gmail.com`
- **Phone:** `8447482005`
- **WhatsApp:** https://wa.me/918447482005
- **Address:** Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India.
- **Google Maps:** https://www.google.com/maps/search/?api=1&query=Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304

---

## Documentation Index

- **[CHANGELOG.md](./CHANGELOG.md)** — Release history (`v2.0.0`, `v1.0.0`) and version notes.
- **[DESIGN.md](./DESIGN.md)** — Sanzo Wada light/dark color system, typography, Japanese *hanko* seal mark, and UI conventions.
- **[SECURITY.md](./SECURITY.md)** — Vulnerability reporting contact and implemented security controls.
- **[docs/API.md](./docs/API.md)** — Complete REST & Server-Sent Events (SSE) API reference.
- **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)** — PostgreSQL, Render, static export, HTTPS, PWA, and environment variables guide.
- **[docs/TESTING.md](./docs/TESTING.md)** — Automated test, build, and end-to-end verification instructions.
- **[docs/RELEASES.md](./docs/RELEASES.md)** — `v2.0.0` release notes, upgrade steps, and tagging checklist.

---

## Project Folder Structure

```
├── app.py                        # Flask entry point & Gunicorn target
├── Procfile                      # Render / WSGI process declaration
├── requirements.txt              # Python dependencies (Flask, Argon2id, Limiter, Psycopg2)
├── package.json                  # Root metadata & helper scripts
├── .env.example                  # Environment variable template (no hardcoded secrets)
├── DESIGN.md                     # Sanzo Wada design system & logo spec
├── README.md                     # Project overview & quickstart
├── docs/
│   ├── API.md                    # Complete REST & SSE API reference
│   ├── DEPLOYMENT.md             # Render, PostgreSQL, GitHub Pages & PWA deployment
│   └── TESTING.md                # Test commands & QA checklist
├── dry_wash/
│   ├── __init__.py               # App factory, /assets /images /fonts static routes, CSP headers
│   ├── config.py                 # Env-driven config + official business defaults
│   ├── db.py                     # Migrations 001–003 (SQLite dev / PostgreSQL prod)
│   ├── auth.py                   # Argon2id password hashing, RBAC, CSRF protection
│   ├── notifications.py          # SMTP email & WhatsApp Cloud API hooks
│   ├── qr.py                     # Pure-Python ISO QR Code SVG generator for UPI
│   ├── utils.py                  # IDs, validators, coupons, UPI & WhatsApp builders
│   ├── routes_pages.py           # SPA serving, SEO metadata, printable invoice, PWA files
│   └── routes_api.py             # REST APIs + SSE live order tracking stream
├── frontend/                     # React 19 + Vite + TypeScript + Tailwind v4 + shadcn/ui
│   ├── index.html                # Loads /fonts/font.css, Leaflet, theme boot script
│   ├── public/
│   │   ├── fonts/                # Self-hosted Anybody & Public Sans (font.css + OFL.txt)
│   │   └── images/               # Hanko seal SVGs, PNG app icons & service photos
│   ├── src/
│   │   ├── index.css             # Sanzo Wada light/dark tokens + salon layout utilities
│   │   ├── components/           # Layout, StatusBadge, AppContext & shadcn/ui primitives
│   │   ├── lib/                  # API client, constants, utilities
│   │   └── pages/                # Home, About, Services/Pricing, Book, Track, Account, Admin
│   └── dist/                     # Compiled production SPA served by Flask
├── templates/                    # Printable invoice & legacy Jinja2 fallback templates
├── static/                       # PWA manifest, Service Worker (sw.js), synced brand assets
├── scripts/
│   └── export_static_frontend.py # Static asset exporter for GitHub Pages
└── tests/
    └── test_app.py               # End-to-end pytest suite
```

---

## Core Features

- **8 Laundry & Care Services:** Wash & Fold, Dry Cleaning, Steam Ironing, Premium Garment Care, Shoe Cleaning, Blanket Cleaning, Curtain Cleaning, and Express Laundry (editable from Admin Dashboard).
- **Customer Booking & Estimator:** Live pricing calculator with dynamic GST (`tax_rate_percent`, default `5%`), coupon validation (`DRYWASH15`, `AQUA20`), optional GPS permission + Leaflet map picker, saved addresses, and instant Booking ID (`DW-...`) confirmation.
- **Live 7-Stage Tracking:** `Booking Received` → `Pickup Scheduled` → `Clothes Received` → `Cleaning in Progress` → `Quality Check` → `Ready for Delivery` → `Delivered` over SSE (`/api/track/stream/<booking_id>`) with polling fallback, timestamped history, and printable GST invoice.
- **Payments & Invoices:** UPI intent, pure-Python scannable UPI QR SVG, Cash on Delivery, gateway test-mode hooks (never stores card numbers), and printable digital invoice (`/invoice/<booking_id>`).
- **One-Time Owner Setup (`SUPER_ADMIN`):** Prefilled for Himanshu Yadav; permanently locks with HTTP `403` once initialized. No hardcoded passwords or fake customer bookings.
- **Admin Operations Console:** Dark Deep Indigo sidebar, overview metrics & Recharts breakdowns, booking triage & status updates, valet assignment, customer records, services/pricing CRUD, staff management, coupons, contact inbox, business settings, and CSV reports.
- **Cross-Platform PWA:** Light/Dark mode switch, responsive desktop/tablet/mobile layouts, installable web app manifest, service worker, and offline fallback page.

---

## Local Installation & Running

1. **Install Python dependencies:**
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set a strong `SECRET_KEY`.
3. **Build the React frontend (if editing `frontend/`):**
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```
4. **Start the server (migrations `001`–`003` run automatically on startup):**
   ```bash
   python3 app.py
   ```
   Open `http://localhost:5000/`.
5. **First-time Owner Setup (`SUPER_ADMIN`):**
   - Open `http://localhost:5000/owner/register`.
   - Verify **Himanshu Yadav**, create your private password + confirmation, and submit.
   - Afterwards `/owner/register` locks with HTTP `403`; use `http://localhost:5000/admin/login`.

For automated tests, deployment, and design tokens, see [docs/TESTING.md](./docs/TESTING.md), [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md), and [DESIGN.md](./DESIGN.md).
