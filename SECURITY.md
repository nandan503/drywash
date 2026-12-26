# Security Policy

## Reporting a Vulnerability

If you discover a security issue in **DRY WASH**, please report it privately rather than opening a public issue:

- **Owner / Contact:** Himanshu Yadav
- **Email:** `nandanhimanshu89@gmail.com`
- **Phone:** `8447482005`

Include steps to reproduce, affected endpoint/page, and any relevant HTTP response details (do not include real passwords or secrets).

---

## Implemented Security Controls

- **Password Hashing:** `Argon2id` (`argon2-cffi`) for customer, staff, admin, and owner accounts.
- **One-Time Owner Initialization:** `/owner/register` enforces a database singleton (`owner_accounts`) and permanently locks with HTTP `403` once a `SUPER_ADMIN` exists. No default or hardcoded admin passwords ship in the codebase.
- **Role-Based Access Control (RBAC):** Server-side checks enforce `SUPER_ADMIN`, `ADMIN`, `STAFF`, and `CUSTOMER` boundaries on every protected endpoint.
- **Sessions & CSRF:** `HttpOnly`, `SameSite=Lax` session cookies (set `SESSION_COOKIE_SECURE=true` in production HTTPS) and `X-CSRF-Token` validation on state-changing authenticated requests.
- **Rate Limiting:** `Flask-Limiter` limits login, owner registration, and password-reset endpoints.
- **HTTP Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: geolocation=(self)`.
- **Password Reset Tokens:** 15-minute SHA-256 hashed tokens persisted in `password_resets`.
- **Payment Hygiene:** UPI intent/QR and gateway hooks never collect or store raw card numbers on the server.
- **Secrets Management:** All secrets and production credentials are read from environment variables (see `.env.example`). Never commit `.env` or local `*.db` files.
