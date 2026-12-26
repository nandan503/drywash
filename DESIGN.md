# DRY WASH — Design System (`DESIGN.md`)

**Brand Positioning:** Everyday & specialist laundry and garment care in Sector 107, Noida (`Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India`).  
**Owner:** Himanshu Yadav (`SUPER_ADMIN`) · **Phone:** `8447482005` · **Email:** `nandanhimanshu89@gmail.com` · **WhatsApp:** `https://wa.me/918447482005`  
**Google Maps:** `https://www.google.com/maps/search/?api=1&query=Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304` (never invent coordinates).

---

## 1. Color Coding — Sanzo Wada *A Dictionary of Color Combinations* (1933–1934)

Primary anchor: **Plate #139** (`Deep Indigo`, `Salvia Blue`, `Neutral Gray`), paired with supporting historic Wada swatches for calm mineral clarity and zero neon glow.

### Light Mode (Default — Washi Paper)
| Role | Sanzo Wada Name | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas / Ground | Washi Paper (softened Ivory Buff) | `#f5f4f0` | Page background |
| Elevated Card | Pure Washi | `#fbfaf7` | Cards, panels, modals, inputs |
| Muted Band | Neutral Gray Mist (softened Plate #139) | `#e4ecea` | Alternating section ground |
| Secondary Tint | Neutral Gray (Plate #139) | `#b5d1cc` | Soft surface band, hover fill, subtle badges |
| Primary Ink & CTA | Deep Indigo (Plate #139) | `#051230` | Headlines, body ink, primary buttons, footer, admin sidebar |
| Secondary Ink | Slate Color | `#34454c` | Supporting paragraphs, table headers, labels (WCAG AA+) |
| Border / Divider | Warm Gray Mist | `#cfd4d1` | Subtle 1px structural borders |
| Structural Accent | Salvia Blue (Plate #139) | `#97acc8` | Active tabs, data bars, secondary links on dark |
| Primary Accent | Cerulean Blue (Plate #1) | `#0093a5` | Logo dot, focus ring, progress fills (`#051230` text on `#0093a5` or `#006d7a` bg with `#ffffff` text) |
| Accent Deep (AA) | Deep Cerulean | `#006d7a` | High-contrast buttons & links on light (`>5.8:1` white text) |
| Success / Ready | Glaucous Green (Plate #7) / Deep Slate Green | `#b4cdc2` / `#112f2c` | Ready for Delivery, Paid, Delivered |
| Warm Highlight | Ivory Buff (Plate #11) | `#ebd3a2` | Soft notice/promo band, pending status tint |
| Destructive / Alert | English Red (Plate #1) / Madder Brown | `#d96629` / `#762c19` | Cancelled, overdue, validation errors |

### Dark Mode (Deep Indigo Night)
| Role | Hex | Usage |
| :--- | :--- | :--- |
| Canvas | `#050c1d` | Deep Indigo night background |
| Card / Surface | `#0d182e` | Elevated cards, drawers, tables |
| Surface High | `#152442` | Hover states, nested panels |
| Foreground Ink | `#edf2f4` | Primary copy & headings |
| Muted Ink | `#a5b5c2` | Secondary copy |
| Primary CTA | `#b5d1cc` | Neutral Gray fill with `#051230` ink |
| Accent | `#97acc8` | Salvia Blue links, rings, active borders |
| Warm Highlight | `#ebd3a2` | Ivory Buff callouts |
| Destructive | `#e68a5c` | Accessible English Red tint on dark |

---

## 2. Typography

Self-hosted open-source fonts served by Flask at `/fonts/font.css` (with `OFL.txt` kept in `frontend/public/fonts/`):
- **Display / Headings (`.ts-title`):** `Anybody` (variable weight `610`, `font-stretch: 78%`, `letter-spacing: -0.005em`, `line-height: 1.04`, `word-spacing: 0.025em`).
- **Body & UI:** `Public Sans` (weights `400`, `500`, `600`, `700`).
- **Tabular Data / IDs / Prices:** `Spline Sans Mono` (`font-variant-numeric: tabular-nums`) only for booking IDs (`DW-...`), invoice numbers, prices, and timestamps.

---

## 3. Logo & Mark (`logo.svg` / `logo-dark.svg` / `favicon.svg`)

A geometric Japanese **hanko seal** with concave quarter-circle corner notches enclosing a symmetric folded-collar **D/W** monogram, a clean negative-space water droplet at the pleat crossing, and **one single floating Cerulean Blue (`#0093a5`) dot** in the upper-right negative space.
- Light surface: `frontend/public/images/logo.svg` (`#051230` ink on transparent/washi).
- Dark surface & footer: `frontend/public/images/logo-dark.svg` (`#f5f4f0` ink on `#051230` plate).
- Browser icon & PWA icons: `favicon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (synced to `static/images/`).

---

## 4. Layout & Art Direction (`salon` editorial draw)

- **Public opening (`.ts-salon`):** Narrow left vertical index with shop info and section jumps, `hero-atelier.jpg` hanging low on the left, smaller `service-wash-fold.jpg` raised high on the right, `Anybody` headline aligned to the smaller work with 1 short plain sentence and 2 direct actions (`Book a pickup`, `Track an order`).
- **Alternating grounds & asymmetric pacing:** Alternate Washi Paper (`#f5f4f0`), Neutral Gray Mist (`#e4ecea`), Ivory Buff (`#f3e8ce`), and Deep Indigo (`#051230`) across **8 distinct sections** on Home (`.ts-piece-2`..`.ts-piece-8`).
- **Avoid ornamental clutter:** No eyebrow kickers, no `01/02/03` numbering badges, no card trios, no neon cyan glows, no serif accents, no fabricated customer testimonials or invented star ratings.
- **Plain B2 English copy:** Verb + object buttons of 2–4 words (`Book a pickup`, `Track an order`, `Copy code`, `Get directions`, `Message on WhatsApp`).
- **Dynamic tax rate:** Always read GST dynamically from backend `tax_rate_percent` (default `5%`) — never hardcode `18% GST`.
- **Zero horizontal overflow:** Use `overflow-x: clip`, responsive grids stacking cleanly at `≤820px`, minimum `44px` touch targets.

---

## 5. Core Components

- **Buttons (`ui/button.tsx`):** Flat crisp contrast, zero glow. Primary `#051230` / `#f5f4f0`, Accent `#006d7a` / `#ffffff`, Outline `1px solid` border.
- **Cards (`ui/card.tsx`):** Soft `#fbfaf7` surfaces with `1px solid #cfd4d1`, subtle shadow `0 8px 24px -8px rgba(5, 18, 48, 0.06)`.
- **Status Badges (`StatusBadge.tsx`):** Sentence-case Sanzo Wada pairings (`#e4ecea`/`#051230`, `#ebd3a2`/`#051230`, `#b4cdc2`/`#112f2c`, `#f4dfd6`/`#762c19`).
- **7-Stage Order Tracker:** `Booking Received` → `Pickup Scheduled` → `Clothes Received` → `Cleaning in Progress` → `Quality Check` → `Ready for Delivery` → `Delivered`.

---

## 6. Stitch Reference

Synced design system and 6-screen desktop flow (`1440px`):  
https://stitch.google.com/projects/12077352228591493406
