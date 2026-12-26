# DRY WASH Deployment Guide

---

## 1. PostgreSQL Setup (Render PostgreSQL / Managed PostgreSQL)

1. Provision a managed PostgreSQL instance on Render (or Neon, Supabase, or RDS).
2. Copy the PostgreSQL URI (`postgresql://USER:PASSWORD@HOST:5432/DBNAME`).
3. Set `DATABASE_URL` to that URI in your backend environment.
4. On first boot, `dry_wash/db.py` idempotently runs migrations:
   - `001_initial_schema` (19 relational tables including `owner_accounts` singleton `CHECK`)
   - `002_seed_catalog_and_settings` (8 services, 2 coupons, official shop settings — zero fake bookings or passwords)
   - `003_update_service_images` (migrates legacy `/static/images/%.svg` service image references to `/images/*.jpg`)

---

## 2. Backend & Built SPA Deployment on Render

Because `frontend/dist/` is built locally with Vite and served directly by Flask (`/assets/`, `/images/`, `/fonts/`, plus SPA fallback in `routes_pages.py`), a single Render Python Web Service can host both the API and the React frontend:

1. Push the repository (including built `frontend/dist/`) to GitHub.
2. On Render, select **New + → Web Service** and connect `https://github.com/nandan503/drywash.in.git`.
3. Configure service commands:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn -w 4 -b 0.0.0.0:$PORT app:app` *(also defined in `Procfile`)*
4. Set Environment Variables (never commit `.env`):
   - `FLASK_ENV=production`
   - `SECRET_KEY=<64-char-random-hex>`
   - `DATABASE_URL=<postgresql-connection-uri>`
   - `SESSION_COOKIE_SECURE=true`
   - `CORS_ORIGINS=https://<your-domain-or-github-pages-origin>`
   - Optional integrations (leave unset until credentials are ready):
     - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`
     - `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
     - `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_KEY_SECRET`

> If you update anything inside `frontend/`, run `cd frontend && npm run build` before committing so `frontend/dist/` stays in sync.

---

## 3. Optional Static Frontend Mirror on GitHub Pages

1. Export static assets:
   ```bash
   python3 scripts/export_static_frontend.py
   ```
2. Publish `dist_static/` via GitHub Pages (HTTPS). Point API requests at your Render HTTPS origin and add the GitHub Pages origin to `CORS_ORIGINS` on Render.

---

## 4. First-Time Owner Initialization in Production

1. Open `https://<your-domain>/owner/register`.
2. Confirm the prefilled details for **Himanshu Yadav** (`nandanhimanshu89@gmail.com`, `8447482005`, `DRY WASH`, `SUPER_ADMIN`).
3. Create a strong private password and confirm it.
4. Once saved in PostgreSQL, `/owner/register` permanently locks with HTTP `403`. Sign in thereafter at `/admin/login`.

---

## 5. Progressive Web App (PWA) & iOS Notes

- **HTTPS Required:** Browsers only register `sw.js` and offer app installation on `https://` (or `http://localhost` locally).
- **Android / Windows / macOS Chrome & Edge:** Clicking **Install app** in the navigation bar triggers the native install prompt.
- **iPhone / iPad (iOS Safari):** Safari does not fire `beforeinstallprompt`. Users install manually via **Share → Add to Home Screen**. Expect stricter cache eviction and background push limits compared to Android Chrome.

---

## 6. Features Requiring External Credentials

- Automated **SMTP email** delivery (password reset links & booking confirmations).
- Automated **WhatsApp Cloud API** messaging (manual `wa.me/918447482005` links already work without keys).
- Live **online payment gateway** settlement/webhooks (UPI intent, QR SVG, and COD tracking work out of the box; never store card numbers).
