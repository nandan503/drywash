# DRY WASH Testing & Verification Guide

---

## 1. Automated Backend Tests (`pytest`)

Run the full Flask + SQLite test suite (uses isolated temporary DB via `tmp_path`):

```bash
python3 -m pytest -v
```

*(On macOS with multiple Python versions, invoke the Python binary that has `requirements.txt` installed, e.g. `/usr/local/bin/python3 -m pytest -v` or `.venv/bin/python -m pytest -v`.)*

Covered workflows in `tests/test_app.py`:
- `test_official_business_info_and_all_pages` — checks exact official DRY WASH details, SSR metadata, and routes across the app.
- `test_complete_end_to_end_laundry_workflow` — owner one-time `SUPER_ADMIN` registration & HTTP `403` lock, customer registration/login, booking creation, admin acceptance & status progression, SSE tracking, payment confirmation, invoice generation, unauthorized access blocking, cancellation rules, and CSV export.
- `test_forgot_and_reset_password_flow` — reset token creation, hashing, expiry verification, and `Argon2id` password update.

---

## 2. Frontend Type-Check & Production Build

```bash
cd frontend
./node_modules/.bin/tsc --noEmit
npm run build
```

Both commands must exit `0`. Note: Vite emits a non-blocking chunk-size warning due to Recharts inside the bundle.

---

## 3. Live Smoke & Visual QA Checklist

Start the local server (`python3 app.py`) and verify:

1. **Health & static fonts:**
   - `GET http://localhost:5000/api/health` returns HTTP `200` with `"status": "ok"`.
   - `GET http://localhost:5000/fonts/font.css` returns HTTP `200` with `Content-Type: text/css; charset=utf-8`.
2. **Design & responsiveness (`1440×900` desktop & `390×844` mobile):**
   - Washi `#f5f4f0` canvas, Deep Indigo `#051230` bands, *hanko* D/W seal logo (`/images/logo.svg` in light, `/images/logo-dark.svg` in dark), `Anybody` condensed display headline, and `Public Sans` body.
   - Zero console errors and zero horizontal overflow on mobile (`scrollWidth <= innerWidth`).
   - Light ↔ Dark theme toggle works cleanly and persists across reloads.
3. **End-to-end customer & admin flows:**
   - `/services` category filter tabs and `/pricing` cost estimator with dynamic GST (`5%` default) and coupon checks (`DRYWASH15`, `AQUA20`).
   - `/book` multi-service pickup booking, optional GPS / Leaflet map pin, confirmation with `DW-` Booking ID and UPI QR SVG.
   - `/track` live 7-stage tracker updates when admin changes status; cancellation allowed only at `Booking Received` / `Pickup Scheduled`.
   - `/owner/register` locks with HTTP `403` once `SUPER_ADMIN` exists.
   - `/admin` dashboard KPI cards, Recharts charts, bookings/customers/services/coupons/messages/staff/settings CRUD, and `/invoice/<booking_id>` print layout.
4. **Cross-browser targets:** Test on Android Chrome, iPhone Safari, Windows Chrome/Edge, macOS Safari, and tablet browsers.
