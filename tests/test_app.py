from datetime import date
import pytest

from dry_wash import create_app
from dry_wash.auth import hash_reset_token
from dry_wash.db import open_connection


@pytest.fixture()
def app_and_client(tmp_path):
    db_file = tmp_path / "test_dry_wash.db"
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": f"sqlite:///{db_file}",
            "SECRET_KEY": "test-dry-wash-secret-key",
            "RATELIMIT_ENABLED": False,
        }
    )
    with app.test_client() as client:
        yield app, client


def test_official_business_info_and_all_pages(app_and_client):
    _app, client = app_and_client
    public_routes = [
        "/",
        "/about",
        "/services",
        "/pricing",
        "/book",
        "/track",
        "/account",
        "/login",
        "/register",
        "/orders",
        "/contact",
        "/faqs",
        "/offline",
        "/owner/register",
        "/admin/login",
        "/manifest.webmanifest",
        "/sw.js",
        "/robots.txt",
        "/sitemap.xml",
    ]
    for route in public_routes:
        resp = client.get(route)
        assert resp.status_code == 200, f"{route} returned {resp.status_code}"

    home_html = client.get("/").data.decode("utf-8")
    assert "Himanshu Yadav" in home_html
    assert "8447482005" in home_html
    assert "Sector 107" in home_html
    assert "Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304" in home_html

    # Owner registration page prefills official owner info and locks after setup
    owner_page = client.get("/owner/register").data.decode("utf-8")
    assert "Himanshu Yadav" in owner_page
    assert "nandanhimanshu89@gmail.com" in owner_page
    assert "8447482005" in owner_page
    assert "SUPER_ADMIN" in owner_page


def test_complete_end_to_end_laundry_workflow(app_and_client):
    app, client = app_and_client

    # 1. Verify NO owner exists initially and NO fake bookings exist
    assert client.get("/api/owner/status").get_json()["initialized"] is False
    assert client.get("/api/admin/overview").status_code == 401
    assert client.get("/admin").status_code == 302

    services = client.get("/api/services").get_json()["services"]
    assert len(services) == 8

    # 2. Customer registers
    reg = client.post(
        "/api/account/register",
        json={
            "name": "Aarav Verma",
            "mobile": "9811122233",
            "email": "aarav@example.com",
            "default_address": "Tower 3, Lotus 300, Sector 107, Noida 201304",
            "password": "CustomerPass2026",
            "confirm_password": "CustomerPass2026",
        },
    )
    assert reg.status_code == 201
    cust_csrf = reg.get_json()["csrf_token"]

    # Unauthorized customer cannot access admin APIs
    assert client.get("/api/admin/overview").status_code == 401
    assert client.post("/api/admin/services", json={"name": "Hack", "price": 10}).status_code == 401

    # Customer logs out and logs back in
    assert client.post("/api/account/logout", headers={"X-CSRF-Token": cust_csrf}).status_code == 200
    login = client.post(
        "/api/account/login",
        json={"identifier": "aarav@example.com", "password": "CustomerPass2026"},
    )
    assert login.status_code == 200
    cust_csrf = login.get_json()["csrf_token"]

    # Customer accesses Customer Dashboard
    assert client.get("/dashboard").status_code == 200

    # 3. Customer creates a booking with pickup, delivery address & optional GPS
    wash_fold = next(s for s in services if s["slug"] == "wash-and-fold")
    dry_clean = next(s for s in services if s["slug"] == "dry-cleaning")
    today = date.today().isoformat()

    booking_resp = client.post(
        "/api/bookings",
        json={
            "customer_name": "Aarav Verma",
            "mobile": "9811122233",
            "email": "aarav@example.com",
            "pickup_address": "Tower 3, Lotus 300, Sector 107, Noida 201304",
            "delivery_address": "Tower 5, Lotus 300, Sector 107, Noida 201304",
            "pickup_lat": 28.5494,
            "pickup_lng": 77.3670,
            "pickup_date": today,
            "pickup_time": "10:00 AM - 12:00 PM",
            "delivery_preference": "Express (24h Priority)",
            "payment_method": "UPI",
            "coupon_code": "DRYWASH15",
            "items": [
                {"service_id": wash_fold["id"], "quantity": 4},
                {"service_id": dry_clean["id"], "quantity": 2},
            ],
        },
    )
    assert booking_resp.status_code == 201
    created = booking_resp.get_json()["booking"]
    bid = created["booking_id"]
    assert bid.startswith("DW-")
    assert created["invoice_number"].startswith("INV-")
    assert "<svg" in created["qr_svg"]

    # Customer views booking in dashboard & order history
    me = client.get("/api/account/me").get_json()
    assert len(me["orders"]) == 1
    assert me["orders"][0]["booking_id"] == bid

    hist = client.post("/api/orders/history", json={}).get_json()
    assert len(hist["orders"]) == 1

    # Customer logs out before owner initializes
    assert client.post("/api/account/logout", headers={"X-CSRF-Token": cust_csrf}).status_code == 200

    # 4. First-time Owner Registration (SUPER_ADMIN) works once, then locks permanently
    owner_reg = client.post(
        "/api/owner/register",
        json={
            "name": "Himanshu Yadav",
            "email": "nandanhimanshu89@gmail.com",
            "mobile": "8447482005",
            "business_name": "DRY WASH",
            "password": "OwnerSecretPassword2026",
            "confirm_password": "OwnerSecretPassword2026",
        },
    )
    assert owner_reg.status_code == 201
    owner_data = owner_reg.get_json()
    assert owner_data["owner"]["role"] == "SUPER_ADMIN"
    assert owner_data["owner"]["owner_id"].startswith("OWN-")
    admin_csrf = owner_data["csrf_token"]

    # Duplicate public owner registration is blocked permanently (both API and page)
    dup_api = client.post(
        "/api/owner/register",
        json={
            "name": "Attacker",
            "email": "attacker@example.com",
            "mobile": "9999999999",
            "password": "Password1234",
            "confirm_password": "Password1234",
        },
    )
    assert dup_api.status_code == 403
    assert client.get("/owner/register").status_code == 403

    # 5. Admin receives booking, accepts, updates order status, assigns staff, and marks payment Paid
    overview = client.get("/api/admin/overview").get_json()["metrics"]
    assert overview["total_orders"] == 1
    assert overview["pending_orders"] == 1

    acc = client.patch(
        f"/api/admin/bookings/{bid}",
        json={"action": "accept", "assigned_staff": "Ramesh (Noida Van 1)"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert acc.status_code == 200
    assert acc.get_json()["booking"]["status"] == "Pickup Scheduled"

    upd = client.patch(
        f"/api/admin/bookings/{bid}",
        json={
            "status": "Cleaning in Progress",
            "status_note": "Hydrocarbon cleaning started",
            "payment_status": "Paid",
        },
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert upd.status_code == 200

    # Record payment transaction
    pay_rec = client.post(
        f"/api/admin/payments/{bid}/record",
        json={"payment_method": "UPI", "payment_status": "Paid"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert pay_rec.status_code == 200

    # 6. Customer tracks updated order & invoice
    track = client.get(f"/api/track?booking_id={bid}&mobile=9811122233").get_json()["booking"]
    assert track["status"] == "Cleaning in Progress"
    assert track["payment_status"] == "Paid"
    assert track["assigned_staff"] == "Ramesh (Noida Van 1)"
    assert track["can_cancel"] is False
    assert len(track["stages"]) == 7

    inv_page = client.get(f"/invoice/{bid}?mobile=9811122233")
    assert inv_page.status_code == 200
    assert bid.encode() in inv_page.data
    assert created["invoice_number"].encode() in inv_page.data

    # 7. SUPER_ADMIN adds, updates, disables, and deletes a service
    add_svc = client.post(
        "/api/admin/services",
        json={"name": "Silk Saree Polish", "price": 349, "unit": "per piece"},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert add_svc.status_code == 201
    new_svc_id = add_svc.get_json()["service"]["id"]

    edit_svc = client.patch(
        f"/api/admin/services/{new_svc_id}",
        json={"price": 399, "is_active": False},
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert edit_svc.status_code == 200
    assert edit_svc.get_json()["service"]["price"] == 399.0

    del_svc = client.delete(
        f"/api/admin/services/{new_svc_id}",
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert del_svc.status_code == 200

    # 8. SUPER_ADMIN creates a STAFF account and verifies STAFF cannot update business settings
    stf = client.post(
        "/api/admin/staff",
        json={
            "name": "Delivery Valet",
            "email": "staff@drywash.com",
            "mobile": "9800011122",
            "role": "STAFF",
            "password": "StaffPass2026",
        },
        headers={"X-CSRF-Token": admin_csrf},
    )
    assert stf.status_code == 201

    # Logout SUPER_ADMIN, login as STAFF
    assert client.post("/api/admin/logout", headers={"X-CSRF-Token": admin_csrf}).status_code == 200
    stf_login = client.post(
        "/api/admin/login",
        json={"username": "staff@drywash.com", "password": "StaffPass2026"},
    )
    assert stf_login.status_code == 200
    stf_csrf = stf_login.get_json()["csrf_token"]

    # STAFF can view bookings but CANNOT update business settings or delete services
    assert client.get("/api/admin/bookings").status_code == 200
    assert (
        client.patch(
            "/api/admin/settings",
            json={"tax_rate_percent": "18"},
            headers={"X-CSRF-Token": stf_csrf},
        ).status_code
        == 403
    )
    assert (
        client.delete("/api/admin/services/1", headers={"X-CSRF-Token": stf_csrf}).status_code == 403
    )


def test_forgot_and_reset_password_flow(app_and_client):
    app, client = app_and_client
    client.post(
        "/api/account/register",
        json={
            "name": "Priya Singh",
            "mobile": "9871112233",
            "email": "priya@example.com",
            "password": "OldPassword1",
            "confirm_password": "OldPassword1",
        },
    )
    forgot = client.post("/api/auth/forgot-password", json={"email": "priya@example.com"})
    assert forgot.status_code == 200

    # Inject a known test token hash via DB to verify reset endpoint
    db = open_connection(app.config["DATABASE_URL"])
    try:
        user = db.query_one("SELECT id FROM users WHERE email = 'priya@example.com'")
        raw_token = "verified-test-reset-token-123"
        db.execute(
            "INSERT INTO password_resets (user_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, '2099-01-01T00:00:00Z', '', '2026-01-01T00:00:00Z')",
            (user["id"], hash_reset_token(raw_token)),
        )
        db.commit()
    finally:
        db.close()

    reset = client.post(
        "/api/auth/reset-password",
        json={
            "token": "verified-test-reset-token-123",
            "password": "NewPassword2026",
            "confirm_password": "NewPassword2026",
        },
    )
    assert reset.status_code == 200

    # Login succeeds with new password and fails with old password
    assert (
        client.post(
            "/api/account/login",
            json={"identifier": "priya@example.com", "password": "OldPassword1"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/account/login",
            json={"identifier": "priya@example.com", "password": "NewPassword2026"},
        ).status_code
        == 200
    )
