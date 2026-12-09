# DRY WASH — Laundry Management & Online Booking Platform

A full-stack, multi-role, PWA-installable laundry platform built for **DRY WASH** (*Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India*).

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

## Project Folder Structure

```
├── app.py                        # Flask entry point & Gunicorn target
├── Procfile                      # Render / WSGI process declaration
├── requirements.txt              # Python dependencies (Flask, Argon2id, Limiter, Psycopg2)
├── package.json                  # Project scripts & static export metadata
├── .env.example                  # Environment variable template (no hardcoded secrets)
├── dry_wash/
│   ├── __init__.py               # App factory, rate limiter, security headers, context
│   ├── config.py                 # Env-driven config + official business defaults
│   ├── db.py                     # Versioned SQL migrations (SQLite dev / PostgreSQL prod)
│   ├── auth.py                   # Argon2id password hashing, RBAC, CSRF protection
│   ├── notifications.py          # SMTP email & WhatsApp Cloud API integration hooks
│   ├── qr.py                     # Pure-Python ISO QR Code SVG generator for UPI
│   ├── utils.py                  # Booking/Invoice IDs, validators, coupons, UPI & WhatsApp builders
│   ├── routes_pages.py           # SSR routes (15 pages + PWA manifest/sw.js + SEO)
│   └── routes_api.py             # REST APIs + SSE live order tracking stream
├── templates/                    # Responsive Light/Dark Jinja2 HTML templates
├── static/
│   ├── css/                      # Deep navy + aqua/turquoise design system & admin CSS
│   ├── js/                       # Booking (GPS/Map), Live SSE Track, Account, Dashboard, Admin JS
│   ├── images/                   # Logo, SVG editorial visuals, and PWA PNG icons
│   ├── manifest.webmanifest      # PWA manifest
│   └── sw.js                     # Offline-capable Service Worker
├── scripts/
│   └── export_static_frontend.py # Static asset exporter for GitHub Pages
├── docs/
│   └── API.md                    # Complete REST & SSE API reference
└── tests/
    └── test_app.py               # Full workflow pytest suite
```

---

## Local Installation & Running

1. **Create virtual environment & install Python dependencies:**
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
3. **Run the server (migrations run automatically on startup):**
   ```bash
   python3 app.py
   ```
4. **First-time Owner Setup (`SUPER_ADMIN`):**
   - Open `http://localhost:5000/owner/register`
   - Verify the prefilled details for **Himanshu Yadav**, enter your private password + confirmation, and submit.
   - Once created, `/owner/register` permanently locks with HTTP 403. Use `http://localhost:5000/admin/login` afterward.

---

## Testing Instructions

Run the complete automated test suite:
```bash
python3 -m pytest -v
```

---

## Deployment Instructions

### 1. PostgreSQL Setup (Render PostgreSQL / Managed PostgreSQL)
1. Provision a managed PostgreSQL database on Render (or Neon/Supabase/RDS).
2. Copy the internal/external connection string (`postgresql://USER:PASSWORD@HOST:5432/DBNAME`).
3. Set `DATABASE_URL` to that PostgreSQL URI; `dry_wash/db.py` automatically runs `001_initial_schema` and `002_seed_catalog_and_settings` on first boot.

### 2. Backend Deployment on Render
1. Push this repository to GitHub.
2. In Render, click **New + → Web Service** and connect your GitHub repo.
3. Configure:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn -w 4 -b 0.0.0.0:$PORT app:app`
4. Add Environment Variables:
   - `FLASK_ENV=production`
   - `SECRET_KEY=<64-char-random-hex>`
   - `DATABASE_URL=<render-postgresql-uri>`
   - `SESSION_COOKIE_SECURE=true`
   - `CORS_ORIGINS=https://<your-github-username>.github.io` (if using GitHub Pages for static assets)
   - Optional notification/gateway keys (`SMTP_*`, `WHATSAPP_API_TOKEN`, `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_KEY_SECRET`).

### 3. GitHub Pages Deployment (Optional Static Frontend / Mirror)
1. Export static assets:
   ```bash
   python3 scripts/export_static_frontend.py
   ```
2. Push the `dist_static/` directory (or configure a GitHub Actions workflow using `actions/upload-pages-artifact` + `actions/deploy-pages`) to publish static frontend assets over HTTPS, pointing API calls to your Render HTTPS URL and listing your GitHub Pages domain in `CORS_ORIGINS`.

### 4. PWA & iOS Installation Notes
- **HTTPS Required:** Browsers only register `sw.js` and allow PWA installation over `https://` (or `http://localhost` for development).
- **Android / Windows / macOS Chrome & Edge:** Shows an automatic **Install App** button in the DRY WASH navbar.
- **iPhone / iPad (iOS Safari):** Apple iOS does not fire `beforeinstallprompt`; iOS users install by tapping **Share (⬆️) → Add to Home Screen** in Safari. Also note iOS imposes stricter storage eviction and limited background push support compared to Android Chrome.
