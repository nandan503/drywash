# DRY WASH REST API Documentation

Base URL (local): `http://localhost:5000/api`  
Authentication: `HttpOnly`, `SameSite=Lax` session cookies + `X-CSRF-Token` header on state-changing authenticated calls (`POST`, `PUT`, `PATCH`, `DELETE`).

---

## 1. Public & Catalog Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (`status`, `database`, `owner_initialized`). |
| `GET` | `/api/services` | Active laundry services joined with live pricing, delivery tiers, time slots, and payment methods. |
| `GET` | `/api/coupons` | Active public promotional coupons. |
| `POST` | `/api/coupons/validate` | Validate `{ code, subtotal }` and compute discount amount. |
| `POST` | `/api/contact` | Persist customer inquiry in `contact_messages`. |

---

## 2. First-Time Owner Registration & Password Recovery

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/owner/status` | Public | Returns `{ "initialized": boolean }`. |
| `POST` | `/api/owner/register` | Public (1-time only) | Creates the single `SUPER_ADMIN` owner account (`Argon2id` hash). Permanently returns `403` once any `SUPER_ADMIN` exists. |
| `POST` | `/api/auth/forgot-password` | Public | Creates a 15-minute SHA-256 reset token in `password_resets` and emails via SMTP when configured. |
| `POST` | `/api/auth/reset-password` | Public | Verifies token and updates `users.password_hash` with `Argon2id`. |

---

## 3. Customer Auth, Dashboard & Bookings

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/account/register` | Public | Register `CUSTOMER` account (`Argon2id`), link existing mobile bookings, create default address. |
| `POST` | `/api/account/login` | Public | Sign in with email or mobile + password. |
| `POST` | `/api/account/logout` | `CUSTOMER` | Clear customer session. |
| `GET` | `/api/account/me` | `CUSTOMER` | Customer profile, active orders, all orders, saved addresses, and notifications. |
| `PATCH` | `/api/account/profile` | `CUSTOMER` | Update customer name, email, and default address. |
| `POST` | `/api/account/addresses` | `CUSTOMER` | Save manual or GPS-pinned customer address. |
| `DELETE` | `/api/account/addresses/<id>` | `CUSTOMER` | Delete a saved address. |
| `POST` | `/api/account/notifications/read` | `CUSTOMER` | Mark customer notifications as read. |
| `POST` | `/api/bookings` | Public / `CUSTOMER` | Create booking across `bookings`, `booking_items`, `orders`, `invoices`, `pickup_delivery_assignments`, `order_status_history`, and `notifications`. |
| `POST` | `/api/bookings/<booking_id>/cancel` | `CUSTOMER` or matching `mobile` | Cancel booking only if status is `Booking Received` or `Pickup Scheduled`. |
| `GET` | `/api/track` | `CUSTOMER` or `booking_id`+`mobile` | Live 7-stage status, timestamps, invoice link, and UPI QR SVG. |
| `GET` | `/api/track/stream/<booking_id>` | `CUSTOMER` or `booking_id`+`mobile` | Server-Sent Events (`text/event-stream`) stream pushing status updates in real time. |
| `POST` | `/api/orders/history` | `CUSTOMER` or `mobile`+`email` | Customer order history. |

---

## 4. Payments

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/payments/create-intent` | `CUSTOMER` or matching `mobile` | Returns UPI URI, scannable QR SVG, and gateway test-mode metadata. Never collects or stores card details. |
| `POST` | `/api/payments/confirm` | `CUSTOMER` or matching `mobile` | Records transaction reference in `payments` and updates `orders` & `invoices`. |

---

## 5. Admin / Owner / Staff Operations (`/api/admin/*`)

| Method | Path | Allowed Roles | Description |
|---|---|---|---|
| `POST` | `/api/admin/login` | Public | Sign in for `SUPER_ADMIN`, `ADMIN`, or `STAFF`. |
| `POST` | `/api/admin/logout` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | Clear admin session. |
| `GET` | `/api/admin/overview` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | KPI metrics, service revenue, payment breakdown, 7-day trend. |
| `GET` | `/api/admin/bookings` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | Search & filter bookings. |
| `PATCH` | `/api/admin/bookings/<booking_id>` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | Accept/reject, advance status, assign valet & slots, update payment status, push customer notification. |
| `GET` | `/api/admin/payments` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | View payment transaction history. |
| `POST` | `/api/admin/payments/<booking_id>/record` | `SUPER_ADMIN`, `ADMIN` | Record manual/gateway payment status. |
| `GET` | `/api/admin/reports/export` | `SUPER_ADMIN`, `ADMIN` | Download CSV operations report. |
| `GET` | `/api/admin/customers` | `SUPER_ADMIN`, `ADMIN`, `STAFF` | List customers and total spend. |
| `POST` / `PATCH` / `DELETE` | `/api/admin/services` | `SUPER_ADMIN`, `ADMIN` | Add, edit, disable, or delete laundry services & pricing. |
| `GET` | `/api/admin/staff` | `SUPER_ADMIN`, `ADMIN` | List staff/admin accounts. |
| `POST` / `PATCH` | `/api/admin/staff` | `SUPER_ADMIN` | Create or update `ADMIN` / `STAFF` accounts & permissions. |
| `GET` / `PATCH` | `/api/admin/settings` | `ADMIN` (GET), `SUPER_ADMIN` (PATCH) | View and update `business_settings` and provider status. |
