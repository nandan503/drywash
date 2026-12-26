import csv
import io
import json
import secrets
import time
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, Response, current_app, jsonify, request, session, stream_with_context, url_for

from .auth import (
    ADMIN_PANEL_ROLES,
    get_csrf_token,
    hash_password,
    hash_reset_token,
    is_admin_authenticated,
    is_customer_authenticated,
    role_required,
    verify_password,
)
from .db import get_business_settings, get_db, super_admin_exists, utc_now_iso
from .notifications import send_email_notification, smtp_configured, whatsapp_api_configured
from .qr import generate_qr_svg
from .utils import (
    ALL_STATUSES,
    CANCELLABLE_STATUSES,
    DELIVERY_FEES,
    ORDER_STAGES,
    PAYMENT_METHODS,
    PICKUP_TIME_SLOTS,
    build_upi_uri,
    build_whatsapp_url,
    compute_coupon_discount,
    format_booking_whatsapp_message,
    generate_booking_id,
    generate_invoice_number,
    generate_transaction_ref,
    generate_uid,
    is_valid_email,
    is_valid_mobile,
    mobiles_match,
    normalize_mobile,
    validate_password_strength,
)

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _push_notification(
    db,
    *,
    customer_id: int | None = None,
    user_id: int | None = None,
    booking_id: str = "",
    title: str,
    message: str,
    email_to: str = "",
) -> None:
    provider_status = "delivered_in_app"
    if email_to and smtp_configured():
        provider_status = send_email_notification(email_to, f"DRY WASH — {title}", message)

    db.execute(
        """
        INSERT INTO notifications (
            customer_id, user_id, booking_id, title, message, channel, provider_status, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, 'in_app', ?, 0, ?)
        """,
        (customer_id, user_id, booking_id, title, message, provider_status, utc_now_iso()),
    )


def _enrich_booking(db, booking: dict, include_qr: bool = True) -> dict:
    items = db.query_all(
        "SELECT * FROM booking_items WHERE booking_pk = ? ORDER BY id ASC",
        (booking["id"],),
    )
    order_row = db.query_one("SELECT * FROM orders WHERE booking_pk = ?", (booking["id"],)) or {}
    assign_row = (
        db.query_one("SELECT * FROM pickup_delivery_assignments WHERE booking_pk = ?", (booking["id"],))
        or {}
    )
    invoice_row = db.query_one("SELECT * FROM invoices WHERE booking_pk = ?", (booking["id"],)) or {}
    history = db.query_all(
        "SELECT * FROM order_status_history WHERE booking_pk = ? ORDER BY id ASC",
        (booking["id"],),
    )
    history_by_status = {entry["status"]: entry["created_at"] for entry in history}

    current_status = booking["status"]
    is_cancelled = current_status == "Cancelled"
    current_idx = ORDER_STAGES.index(current_status) if current_status in ORDER_STAGES else -1

    stages = []
    for idx, stage_name in enumerate(ORDER_STAGES):
        completed = (not is_cancelled and idx <= current_idx) or (stage_name in history_by_status)
        stages.append(
            {
                "name": stage_name,
                "completed": completed,
                "is_current": (not is_cancelled and stage_name == current_status),
                "timestamp": history_by_status.get(stage_name, ""),
            }
        )

    settings = get_business_settings(db)
    upi_vpa = settings.get("upi_vpa") or current_app.config["UPI_VPA"]
    wa_num = settings.get("whatsapp_number") or current_app.config["WHATSAPP_NUMBER"]

    tracking_url = url_for(
        "pages.track",
        booking_id=booking["booking_id"],
        mobile=booking["mobile"],
        _external=True,
    )
    invoice_url = url_for(
        "pages.invoice",
        booking_id=booking["booking_id"],
        mobile=booking["mobile"],
        _external=False,
    )
    wa_message = format_booking_whatsapp_message(booking, tracking_url)
    whatsapp_url = build_whatsapp_url(wa_num, wa_message)
    upi_uri = build_upi_uri(
        upi_vpa,
        current_app.config["UPI_PAYEE_NAME"],
        float(booking["total_amount"]),
        booking["booking_id"],
    )

    enriched = dict(booking)
    enriched["order_uid"] = order_row.get("order_uid", "")
    enriched["payment_status"] = order_row.get("payment_status", "Unpaid")
    enriched["payment_method"] = order_row.get("payment_method", "Cash on Delivery")
    enriched["payment_reference"] = order_row.get("payment_reference", "")
    enriched["admin_notes"] = order_row.get("admin_notes", "")
    enriched["cancellation_reason"] = order_row.get("cancellation_reason", "")
    enriched["assigned_staff"] = assign_row.get("staff_name", "")
    enriched["pickup_slot_confirmed"] = assign_row.get("pickup_slot_confirmed", "")
    enriched["delivery_slot_confirmed"] = assign_row.get("delivery_slot_confirmed", "")
    enriched["invoice_number"] = invoice_row.get("invoice_number", "")
    enriched["items"] = items
    enriched["history"] = history
    enriched["stages"] = stages
    enriched["can_cancel"] = current_status in CANCELLABLE_STATUSES
    enriched["tracking_url"] = tracking_url
    enriched["invoice_url"] = invoice_url
    enriched["whatsapp_url"] = whatsapp_url
    enriched["upi_uri"] = upi_uri
    if include_qr:
        enriched["qr_svg"] = generate_qr_svg(upi_uri, module_px=4)
    return enriched


def _active_services_with_pricing(db, include_inactive: bool = False) -> list[dict]:
    where = "" if include_inactive else "WHERE s.is_active = 1"
    return db.query_all(
        f"""
        SELECT s.*, p.base_price AS price, p.express_multiplier, p.currency
        FROM services s
        JOIN pricing p ON p.service_id = s.id
        {where}
        ORDER BY s.sort_order ASC, s.id ASC
        """
    )


@api_bp.get("/health")
def health():
    db = get_db()
    return jsonify(
        {
            "status": "ok",
            "brand": "DRY WASH",
            "database": db.dialect,
            "owner_initialized": super_admin_exists(db),
        }
    )


@api_bp.get("/public/meta")
def public_meta():
    """Return authoritative DRY WASH metadata, session summaries, and CSRF token."""
    db = get_db()
    settings = get_business_settings(db)
    raw_tax = settings.get("tax_rate_percent")
    try:
        tax_rate = float(raw_tax) if raw_tax not in (None, "") else float(current_app.config["TAX_RATE_PERCENT"])
    except (TypeError, ValueError):
        tax_rate = float(current_app.config["TAX_RATE_PERCENT"])

    customer_summary = None
    if is_customer_authenticated():
        customer_summary = {
            "id": session.get("customer_id"),
            "name": session.get("customer_name", ""),
            "role": session.get("customer_role", "CUSTOMER"),
        }

    admin_summary = None
    if is_admin_authenticated():
        admin_summary = {
            "uid": session.get("admin_uid", ""),
            "name": session.get("admin_name", ""),
            "email": session.get("admin_email", ""),
            "role": session.get("admin_role", ""),
        }

    return jsonify(
        {
            "brand_name": settings.get("business_name") or current_app.config["BUSINESS_NAME"],
            "owner_name": settings.get("owner_name") or current_app.config["OWNER_NAME"],
            "business_email": settings.get("business_email") or current_app.config["BUSINESS_EMAIL"],
            "business_phone": settings.get("business_phone") or current_app.config["BUSINESS_PHONE"],
            "whatsapp_url": settings.get("whatsapp_url") or current_app.config["WHATSAPP_URL"],
            "business_address": settings.get("business_address") or current_app.config["BUSINESS_ADDRESS"],
            "google_maps_url": settings.get("google_maps_url") or current_app.config["GOOGLE_MAPS_URL"],
            "operating_hours": settings.get("operating_hours") or "Mon–Sun: 7:30 AM – 9:30 PM",
            "tax_rate_percent": tax_rate,
            "upi_vpa": settings.get("upi_vpa") or current_app.config["UPI_VPA"],
            "owner_initialized": super_admin_exists(db),
            "customer": customer_summary,
            "admin": admin_summary,
            "csrf_token": get_csrf_token(),
        }
    )


@api_bp.get("/services")
def list_services():
    db = get_db()
    services = _active_services_with_pricing(db, include_inactive=False)
    return jsonify(
        {
            "services": services,
            "delivery_options": DELIVERY_FEES,
            "time_slots": PICKUP_TIME_SLOTS,
            "payment_methods": PAYMENT_METHODS,
        }
    )


@api_bp.get("/coupons")
def list_public_coupons():
    db = get_db()
    coupons = db.query_all(
        "SELECT id, code, title, description, discount_type, discount_value, min_order_amount, max_discount "
        "FROM coupons WHERE is_active = 1 ORDER BY id ASC"
    )
    return jsonify({"coupons": coupons})


@api_bp.post("/coupons/validate")
def validate_coupon():
    data = request.get_json(silent=True) or {}
    code = (data.get("code") or "").strip().upper()
    try:
        subtotal = float(data.get("subtotal") or 0.0)
    except (TypeError, ValueError):
        return jsonify({"valid": False, "message": "Invalid subtotal amount."}), 400

    if not code:
        return jsonify({"valid": False, "message": "Please enter a coupon code."}), 400

    db = get_db()
    coupon = db.query_one("SELECT * FROM coupons WHERE UPPER(code) = ?", (code,))
    discount, error = compute_coupon_discount(coupon, subtotal)
    if error:
        return jsonify({"valid": False, "message": error, "discount_amount": 0.0}), 400

    return jsonify(
        {
            "valid": True,
            "code": coupon["code"],
            "title": coupon["title"],
            "discount_amount": discount,
            "message": f"Coupon {coupon['code']} applied! You save ₹{discount:.2f}.",
        }
    )


# -------------------- FIRST-TIME OWNER REGISTRATION & AUTH --------------------


@api_bp.get("/owner/status")
def owner_status():
    db = get_db()
    return jsonify({"initialized": super_admin_exists(db)})


@api_bp.post("/owner/register")
def owner_register():
    """One-time SUPER_ADMIN owner initialization; permanently blocked once an owner exists."""
    db = get_db()
    if super_admin_exists(db):
        return jsonify(
            {"error": "Owner registration is closed. A SUPER_ADMIN account already exists."}
        ), 403

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    mobile = normalize_mobile(data.get("mobile") or "")
    business_name = (data.get("business_name") or current_app.config["BUSINESS_NAME"]).strip()
    password = data.get("password") or ""
    confirm_password = data.get("confirm_password") or ""

    errors = {}
    if len(name) < 2:
        errors["name"] = "Owner name is required."
    if not is_valid_email(email):
        errors["email"] = "Please enter a valid email address."
    if not is_valid_mobile(mobile):
        errors["mobile"] = "Please enter a valid 10–15 digit mobile number."
    pw_err = validate_password_strength(password)
    if pw_err:
        errors["password"] = pw_err
    if password != confirm_password:
        errors["confirm_password"] = "Passwords do not match."

    if errors:
        return jsonify({"error": "Please fix the highlighted registration fields.", "fields": errors}), 400

    now = utc_now_iso()
    owner_id = generate_uid("OWN")
    user_uid = generate_uid("USR")
    pw_hash = hash_password(password)

    try:
        # Double-check inside transaction + singleton_slot=1 DB constraint
        if super_admin_exists(db):
            return jsonify({"error": "Owner registration is closed."}), 403

        if db.query_one("SELECT id FROM users WHERE LOWER(email) = ? OR mobile = ?", (email, mobile)):
            return jsonify({"error": "Email or mobile number already in use."}), 409

        user_id = db.insert(
            """
            INSERT INTO users (
                unique_uid, name, email, mobile, password_hash, role, is_active, email_verified, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'SUPER_ADMIN', 1, 1, ?, ?)
            """,
            (user_uid, name, email, mobile, pw_hash, now, now),
        )
        db.execute(
            """
            INSERT INTO owner_accounts (user_id, owner_id, business_name, singleton_slot, created_at)
            VALUES (?, ?, ?, 1, ?)
            """,
            (user_id, owner_id, business_name, now),
        )
        db.commit()
    except Exception:
        db.rollback()
        return jsonify(
            {"error": "Owner registration is closed or could not be completed."}
        ), 403

    session["admin_user_id"] = user_id
    session["admin_uid"] = owner_id
    session["admin_name"] = name
    session["admin_email"] = email
    session["admin_role"] = "SUPER_ADMIN"
    session.permanent = True
    csrf_token = get_csrf_token()

    return jsonify(
        {
            "message": "SUPER_ADMIN owner account initialized successfully.",
            "owner": {
                "owner_id": owner_id,
                "name": name,
                "email": email,
                "mobile": mobile,
                "business_name": business_name,
                "role": "SUPER_ADMIN",
            },
            "csrf_token": csrf_token,
        }
    ), 201


@api_bp.post("/auth/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not is_valid_email(email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    db = get_db()
    user = db.query_one("SELECT id, email, name, is_active FROM users WHERE LOWER(email) = ?", (email,))
    if not user or not int(user["is_active"]):
        return jsonify(
            {
                "message": "If an account exists for that email and email delivery is configured, reset instructions have been sent.",
                "email_provider_configured": smtp_configured(),
            }
        )

    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_reset_token(raw_token)
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).strftime("%Y-%m-%dT%H:%M:%SZ")
    now = utc_now_iso()

    db.execute(
        "INSERT INTO password_resets (user_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, '', ?)",
        (user["id"], token_hash, expires_at, now),
    )
    db.commit()

    reset_url = url_for("pages.reset_password", token=raw_token, _external=True)
    if smtp_configured():
        send_email_notification(
            user["email"],
            "DRY WASH — Password Reset",
            f"Hello {user['name']},\n\nReset your DRY WASH password within 15 minutes:\n{reset_url}",
        )
        return jsonify(
            {
                "message": "Password reset instructions sent to your registered email.",
                "email_provider_configured": True,
            }
        )

    return jsonify(
        {
            "message": "Reset token generated, but SMTP email provider is not configured on this server. Configure SMTP_* environment variables to send reset emails.",
            "email_provider_configured": False,
        }
    )


@api_bp.post("/auth/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    raw_token = (data.get("token") or "").strip()
    password = data.get("password") or ""
    confirm_password = data.get("confirm_password") or ""

    if not raw_token:
        return jsonify({"error": "Reset token is required."}), 400
    pw_err = validate_password_strength(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400
    if password != confirm_password:
        return jsonify({"error": "Passwords do not match."}), 400

    db = get_db()
    token_hash = hash_reset_token(raw_token)
    rec = db.query_one("SELECT * FROM password_resets WHERE token_hash = ?", (token_hash,))
    if not rec or rec["used_at"]:
        return jsonify({"error": "Invalid or already used reset token."}), 400

    now = utc_now_iso()
    if rec["expires_at"] < now:
        return jsonify({"error": "Reset token has expired. Please request a new one."}), 400

    db.execute(
        "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
        (hash_password(password), now, rec["user_id"]),
    )
    db.execute("UPDATE password_resets SET used_at = ? WHERE id = ?", (now, rec["id"]))
    db.commit()
    return jsonify({"message": "Password reset successfully. You may now sign in."})


# -------------------- BOOKINGS, REAL-TIME TRACKING & PAYMENTS --------------------


@api_bp.post("/bookings")
def create_booking():
    data = request.get_json(silent=True) or {}

    customer_name = (data.get("customer_name") or "").strip()
    mobile = normalize_mobile(data.get("mobile") or "")
    email = (data.get("email") or "").strip().lower()
    pickup_address = (data.get("pickup_address") or "").strip()
    delivery_address = (data.get("delivery_address") or pickup_address).strip()
    pickup_date = (data.get("pickup_date") or "").strip()
    pickup_time = (data.get("pickup_time") or "").strip()
    delivery_preference = (data.get("delivery_preference") or "").strip()
    special_instructions = (data.get("special_instructions") or "").strip()
    coupon_code = (data.get("coupon_code") or "").strip().upper()
    payment_method = (data.get("payment_method") or "Cash on Delivery").strip()

    pickup_lat = data.get("pickup_lat")
    pickup_lng = data.get("pickup_lng")
    delivery_lat = data.get("delivery_lat")
    delivery_lng = data.get("delivery_lng")

    errors = {}
    if len(customer_name) < 2:
        errors["customer_name"] = "Please enter your full name."
    if not is_valid_mobile(mobile):
        errors["mobile"] = "Please enter a valid 10–15 digit mobile number."
    if not is_valid_email(email):
        errors["email"] = "Please enter a valid email address."
    if len(pickup_address) < 8:
        errors["pickup_address"] = "Please enter a complete pickup address."
    if len(delivery_address) < 8:
        errors["delivery_address"] = "Please enter a complete delivery address."
    if not pickup_date:
        errors["pickup_date"] = "Please select a pickup date."
    else:
        try:
            if date.fromisoformat(pickup_date) < date.today():
                errors["pickup_date"] = "Pickup date cannot be in the past."
        except ValueError:
            errors["pickup_date"] = "Invalid pickup date format."
    if pickup_time not in PICKUP_TIME_SLOTS:
        errors["pickup_time"] = "Please select a valid pickup time slot."
    if delivery_preference not in DELIVERY_FEES:
        errors["delivery_preference"] = "Please select a valid delivery preference."
    if payment_method not in PAYMENT_METHODS:
        errors["payment_method"] = "Please select a valid payment method."

    raw_items = data.get("items")
    if not raw_items and data.get("service_id"):
        raw_items = [{"service_id": data.get("service_id"), "quantity": data.get("quantity", 1)}]
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        errors["items"] = "Please select at least one laundry service."

    if errors:
        return jsonify({"error": "Please review the highlighted fields.", "fields": errors}), 400

    db = get_db()
    resolved_items = []
    subtotal = 0.0
    total_quantity = 0

    for item in raw_items:
        try:
            svc_id = int(item.get("service_id"))
            qty = int(item.get("quantity"))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid service or quantity selection."}), 400
        if qty < 1 or qty > 500:
            return jsonify({"error": "Quantity per service must be between 1 and 500."}), 400

        svc = db.query_one(
            """
            SELECT s.*, p.base_price AS price
            FROM services s
            JOIN pricing p ON p.service_id = s.id
            WHERE s.id = ? AND s.is_active = 1
            """,
            (svc_id,),
        )
        if not svc:
            return jsonify({"error": f"Selected service (ID {svc_id}) is unavailable."}), 400

        unit_price = float(svc["price"])
        line_total = round(unit_price * qty, 2)
        subtotal += line_total
        total_quantity += qty
        resolved_items.append(
            {
                "service_id": svc["id"],
                "service_name": svc["name"],
                "unit": svc["unit"],
                "unit_price": unit_price,
                "quantity": qty,
                "line_total": line_total,
            }
        )

    subtotal = round(subtotal, 2)
    delivery_fee = float(DELIVERY_FEES[delivery_preference])

    discount_amount = 0.0
    applied_coupon = ""
    if coupon_code:
        coupon = db.query_one("SELECT * FROM coupons WHERE UPPER(code) = ?", (coupon_code,))
        discount_amount, coupon_err = compute_coupon_discount(coupon, subtotal)
        if coupon_err:
            return jsonify({"error": coupon_err, "fields": {"coupon_code": coupon_err}}), 400
        applied_coupon = coupon["code"]

    settings = get_business_settings(db)
    tax_rate = float(settings.get("tax_rate_percent") or current_app.config["TAX_RATE_PERCENT"])
    taxable = max(0.0, subtotal - discount_amount + delivery_fee)
    tax_amount = round(taxable * (tax_rate / 100.0), 2)
    total_amount = round(taxable + tax_amount, 2)

    service_summary = (
        resolved_items[0]["service_name"]
        if len(resolved_items) == 1
        else f"{resolved_items[0]['service_name']} + {len(resolved_items) - 1} more"
    )

    now = utc_now_iso()

    try:
        existing_customers = db.query_all("SELECT * FROM customers")
        customer = next((c for c in existing_customers if mobiles_match(c["mobile"], mobile)), None)

        if customer:
            customer_id = customer["id"]
            db.execute(
                "UPDATE customers SET name = ?, email = ?, default_address = ?, updated_at = ? WHERE id = ?",
                (customer_name, email, pickup_address, now, customer_id),
            )
        else:
            customer_uid = generate_uid("CUS")
            linked_user_id = session.get("customer_user_id") if is_customer_authenticated() else None
            customer_id = db.insert(
                """
                INSERT INTO customers (user_id, customer_uid, name, mobile, email, default_address, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (linked_user_id, customer_uid, customer_name, mobile, email, pickup_address, now, now),
            )

        booking_id = generate_booking_id()
        while db.query_one("SELECT id FROM bookings WHERE booking_id = ?", (booking_id,)):
            booking_id = generate_booking_id()

        booking_pk = db.insert(
            """
            INSERT INTO bookings (
                booking_id, customer_id, customer_name, mobile, email,
                pickup_address, delivery_address, pickup_lat, pickup_lng, delivery_lat, delivery_lng,
                service_summary, total_quantity, pickup_date, pickup_time, delivery_preference,
                special_instructions, coupon_code, subtotal, delivery_fee, discount_amount,
                tax_amount, total_amount, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                booking_id,
                customer_id,
                customer_name,
                mobile,
                email,
                pickup_address,
                delivery_address,
                float(pickup_lat) if pickup_lat not in (None, "") else None,
                float(pickup_lng) if pickup_lng not in (None, "") else None,
                float(delivery_lat) if delivery_lat not in (None, "") else None,
                float(delivery_lng) if delivery_lng not in (None, "") else None,
                service_summary,
                total_quantity,
                pickup_date,
                pickup_time,
                delivery_preference,
                special_instructions,
                applied_coupon,
                subtotal,
                delivery_fee,
                discount_amount,
                tax_amount,
                total_amount,
                "Booking Received",
                now,
                now,
            ),
        )

        for item in resolved_items:
            db.execute(
                """
                INSERT INTO booking_items (
                    booking_pk, service_id, service_name, unit, unit_price, quantity, line_total
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    booking_pk,
                    item["service_id"],
                    item["service_name"],
                    item["unit"],
                    item["unit_price"],
                    item["quantity"],
                    item["line_total"],
                ),
            )

        order_uid = generate_uid("ORD")
        db.execute(
            """
            INSERT INTO orders (
                order_uid, booking_pk, booking_id, customer_id, current_stage,
                payment_status, payment_method, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'Booking Received', 'Unpaid', ?, ?, ?)
            """,
            (order_uid, booking_pk, booking_id, customer_id, payment_method, now, now),
        )

        invoice_number = generate_invoice_number()
        db.execute(
            """
            INSERT INTO invoices (
                invoice_number, booking_pk, booking_id, customer_id,
                subtotal, delivery_fee, discount_amount, tax_amount, total_amount, payment_status, issued_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', ?)
            """,
            (
                invoice_number,
                booking_pk,
                booking_id,
                customer_id,
                subtotal,
                delivery_fee,
                discount_amount,
                tax_amount,
                total_amount,
                now,
            ),
        )

        db.execute(
            """
            INSERT INTO pickup_delivery_assignments (
                booking_pk, staff_name, pickup_slot_confirmed, assigned_at, updated_at
            ) VALUES (?, '', ?, ?, ?)
            """,
            (booking_pk, pickup_time, now, now),
        )

        db.execute(
            """
            INSERT INTO order_status_history (booking_pk, status, note, updated_by, created_at)
            VALUES (?, 'Booking Received', ?, 'Customer', ?)
            """,
            (booking_pk, f"Pickup scheduled for {pickup_date} ({pickup_time}) via {payment_method}.", now),
        )

        _push_notification(
            db,
            customer_id=customer_id,
            booking_id=booking_id,
            title="Booking Confirmed",
            message=f"DRY WASH pickup {booking_id} confirmed for {pickup_date} ({pickup_time}). Total: ₹{total_amount:.2f}.",
            email_to=email,
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        current_app.logger.exception("Failed to create booking: %s", exc)
        return jsonify({"error": "Unable to complete booking right now. Please try again."}), 500

    booking = db.query_one("SELECT * FROM bookings WHERE id = ?", (booking_pk,))
    return jsonify(
        {
            "message": "Your DRY WASH pickup booking is confirmed.",
            "booking": _enrich_booking(db, booking),
        }
    ), 201


@api_bp.post("/bookings/<booking_id>/cancel")
def cancel_booking(booking_id: str):
    data = request.get_json(silent=True) or {}
    mobile = (data.get("mobile") or "").strip()
    reason = (data.get("reason") or "Cancelled by customer").strip()

    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    authorized = False
    if is_customer_authenticated() and session.get("customer_id") == booking["customer_id"]:
        authorized = True
    elif mobile and mobiles_match(booking["mobile"], mobile):
        authorized = True

    if not authorized:
        return jsonify({"error": "Verify your registered mobile number or sign in to cancel."}), 403

    if booking["status"] == "Cancelled":
        return jsonify({"error": "This booking is already cancelled."}), 400

    if booking["status"] not in CANCELLABLE_STATUSES:
        return jsonify(
            {
                "error": (
                    f"Cancellation unavailable once order reaches '{booking['status']}'. "
                    "Cancellations are permitted only before clothes are collected."
                )
            }
        ), 400

    now = utc_now_iso()
    try:
        db.execute("UPDATE bookings SET status = 'Cancelled', updated_at = ? WHERE id = ?", (now, booking["id"]))
        db.execute(
            "UPDATE orders SET current_stage = 'Cancelled', cancellation_reason = ?, updated_at = ? WHERE booking_pk = ?",
            (reason, now, booking["id"]),
        )
        db.execute(
            "INSERT INTO order_status_history (booking_pk, status, note, updated_by, created_at) VALUES (?, 'Cancelled', ?, 'Customer', ?)",
            (booking["id"], reason, now),
        )
        _push_notification(
            db,
            customer_id=booking["customer_id"],
            booking_id=booking["booking_id"],
            title="Booking Cancelled",
            message=f"Booking {booking['booking_id']} cancelled: {reason}",
            email_to=booking["email"],
        )
        db.commit()
    except Exception:
        db.rollback()
        return jsonify({"error": "Unable to cancel booking."}), 500

    updated = db.query_one("SELECT * FROM bookings WHERE id = ?", (booking["id"],))
    return jsonify(
        {
            "message": f"Booking {updated['booking_id']} has been cancelled.",
            "booking": _enrich_booking(db, updated),
        }
    )


@api_bp.post("/payments/create-intent")
def create_payment_intent():
    data = request.get_json(silent=True) or {}
    booking_id = (data.get("booking_id") or "").strip().upper()
    mobile = (data.get("mobile") or "").strip()
    method = (data.get("payment_method") or "UPI").strip()

    if method not in PAYMENT_METHODS:
        return jsonify({"error": "Unsupported payment method."}), 400

    db = get_db()
    booking = db.query_one("SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id,))
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    if not (
        (is_customer_authenticated() and session.get("customer_id") == booking["customer_id"])
        or mobiles_match(booking["mobile"], mobile)
    ):
        return jsonify({"error": "Verification failed for payment intent."}), 403

    if booking["status"] == "Cancelled":
        return jsonify({"error": "Cannot pay for a cancelled booking."}), 400

    settings = get_business_settings(db)
    upi_vpa = settings.get("upi_vpa") or current_app.config["UPI_VPA"]
    upi_uri = build_upi_uri(
        upi_vpa,
        current_app.config["UPI_PAYEE_NAME"],
        float(booking["total_amount"]),
        booking["booking_id"],
    )
    gateway_configured = bool(current_app.config.get("PAYMENT_GATEWAY_KEY_ID"))

    return jsonify(
        {
            "booking_id": booking["booking_id"],
            "amount": float(booking["total_amount"]),
            "currency": "INR",
            "payment_method": method,
            "gateway": current_app.config["PAYMENT_GATEWAY_PROVIDER"],
            "gateway_test_mode": not gateway_configured,
            "upi_vpa": upi_vpa,
            "upi_uri": upi_uri,
            "qr_svg": generate_qr_svg(upi_uri, module_px=5),
        }
    )


@api_bp.post("/payments/confirm")
def confirm_payment():
    """Record UPI/QR/Gateway test-mode or Cash on Delivery payment without ever storing card details."""
    data = request.get_json(silent=True) or {}
    booking_id = (data.get("booking_id") or "").strip().upper()
    mobile = (data.get("mobile") or "").strip()
    method = (data.get("payment_method") or "UPI").strip()
    supplied_ref = (data.get("transaction_ref") or "").strip()

    if method not in PAYMENT_METHODS:
        return jsonify({"error": "Unsupported payment method."}), 400

    db = get_db()
    booking = db.query_one("SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id,))
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    if not (
        (is_customer_authenticated() and session.get("customer_id") == booking["customer_id"])
        or mobiles_match(booking["mobile"], mobile)
    ):
        return jsonify({"error": "Verification failed."}), 403

    if booking["status"] == "Cancelled":
        return jsonify({"error": "Cannot settle a cancelled order."}), 400

    now = utc_now_iso()
    txn_ref = supplied_ref or generate_transaction_ref()
    # Cash on Delivery remains Unpaid until physical collection; digital methods in test/UPI mark Pending Verification or Paid
    if method == "Cash on Delivery":
        new_pay_status = "Unpaid"
        paid_at = ""
    elif method == "Online Payment Gateway" and not current_app.config.get("PAYMENT_GATEWAY_KEY_ID"):
        # Test mode gateway simulation clearly tagged
        new_pay_status = "Paid"
        paid_at = now
    else:
        new_pay_status = "Paid"
        paid_at = now

    try:
        db.execute(
            "UPDATE orders SET payment_method = ?, payment_status = ?, payment_reference = ?, updated_at = ? WHERE booking_pk = ?",
            (method, new_pay_status, txn_ref, now, booking["id"]),
        )
        db.execute(
            "UPDATE invoices SET payment_status = ? WHERE booking_pk = ?",
            (new_pay_status, booking["id"]),
        )
        db.execute(
            """
            INSERT INTO payments (
                booking_pk, booking_id, transaction_ref, payment_method, gateway,
                gateway_order_id, amount, status, paid_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                booking["id"],
                booking["booking_id"],
                txn_ref,
                method,
                current_app.config["PAYMENT_GATEWAY_PROVIDER"],
                f"GW-{booking['booking_id']}",
                float(booking["total_amount"]),
                new_pay_status,
                paid_at,
                now,
            ),
        )
        _push_notification(
            db,
            customer_id=booking["customer_id"],
            booking_id=booking["booking_id"],
            title="Payment Updated",
            message=f"Payment for {booking['booking_id']} recorded as {new_pay_status} via {method} (Ref: {txn_ref}).",
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        current_app.logger.exception("Payment confirm error: %s", exc)
        return jsonify({"error": "Failed to record payment."}), 500

    updated = db.query_one("SELECT * FROM bookings WHERE id = ?", (booking["id"],))
    return jsonify(
        {
            "message": f"Payment status set to {new_pay_status} ({method}).",
            "transaction_ref": txn_ref,
            "booking": _enrich_booking(db, updated),
        }
    )


@api_bp.get("/track")
def track_order():
    booking_id = (request.args.get("booking_id") or "").strip().upper()
    mobile = (request.args.get("mobile") or "").strip()

    if not booking_id:
        return jsonify({"error": "Booking ID is required."}), 400

    db = get_db()
    booking = db.query_one("SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id,))
    if not booking:
        return jsonify({"error": "No order found with that Booking ID."}), 404

    is_owner = is_customer_authenticated() and session.get("customer_id") == booking["customer_id"]
    if not is_owner:
        if not mobile or not mobiles_match(booking["mobile"], mobile):
            return jsonify(
                {"error": "Please provide the registered mobile number for this Booking ID."}
            ), 403

    return jsonify({"booking": _enrich_booking(db, booking)})


@api_bp.get("/track/stream/<booking_id>")
def track_order_stream(booking_id: str):
    """Server-Sent Events endpoint pushing real-time order updates to open customer browsers."""
    mobile = (request.args.get("mobile") or "").strip()
    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    is_owner = is_customer_authenticated() and session.get("customer_id") == booking["customer_id"]
    if not is_owner and (not mobile or not mobiles_match(booking["mobile"], mobile)):
        return jsonify({"error": "Unauthorized tracking stream."}), 403

    def event_stream():
        last_updated = ""
        # Stream up to 6 checks cleanly per connection before browser EventSource reconnects
        for _ in range(6):
            row = db.query_one(
                "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
            )
            if row and row["updated_at"] != last_updated:
                last_updated = row["updated_at"]
                payload = json.dumps({"booking": _enrich_booking(db, row, include_qr=False)})
                yield f"data: {payload}\n\n"
            else:
                yield ": keepalive\n\n"
            time.sleep(3)

    return Response(stream_with_context(event_stream()), mimetype="text/event-stream")


@api_bp.post("/orders/history")
def customer_order_history():
    db = get_db()
    data = request.get_json(silent=True) or {}
    mobile = (data.get("mobile") or "").strip()
    email = (data.get("email") or "").strip().lower()

    if is_customer_authenticated() and not mobile and not email:
        cid = session["customer_id"]
        rows = db.query_all(
            "SELECT * FROM bookings WHERE customer_id = ? ORDER BY created_at DESC, id DESC", (cid,)
        )
        return jsonify({"orders": [_enrich_booking(db, b, include_qr=False) for b in rows]})

    if not is_valid_mobile(mobile) or not is_valid_email(email):
        return jsonify({"error": "Enter both your registered mobile number and email address."}), 400

    rows = db.query_all(
        "SELECT * FROM bookings WHERE LOWER(email) = ? ORDER BY created_at DESC, id DESC",
        (email,),
    )
    matched = [b for b in rows if mobiles_match(b["mobile"], mobile)]
    return jsonify({"orders": [_enrich_booking(db, b, include_qr=False) for b in matched]})


@api_bp.post("/contact")
def submit_contact():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    mobile = normalize_mobile(data.get("mobile") or "")
    subject = (data.get("subject") or "").strip()
    message = (data.get("message") or "").strip()

    errors = {}
    if len(name) < 2:
        errors["name"] = "Please enter your name."
    if not is_valid_email(email):
        errors["email"] = "Please enter a valid email address."
    if mobile and not is_valid_mobile(mobile):
        errors["mobile"] = "Please enter a valid mobile number."
    if len(subject) < 3:
        errors["subject"] = "Please enter a subject."
    if len(message) < 10:
        errors["message"] = "Please write a message of at least 10 characters."

    if errors:
        return jsonify({"error": "Please check your inquiry details.", "fields": errors}), 400

    db = get_db()
    msg_id = db.insert(
        """
        INSERT INTO contact_messages (name, email, mobile, subject, message, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'New', ?)
        """,
        (name, email, mobile, subject, message, utc_now_iso()),
    )
    db.commit()
    return jsonify(
        {
            "message": "Thank you for contacting DRY WASH. Our team will respond shortly.",
            "id": msg_id,
        }
    ), 201


# -------------------- CUSTOMER ACCOUNT & DASHBOARD APIs --------------------


@api_bp.post("/account/register")
def account_register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    mobile = normalize_mobile(data.get("mobile") or "")
    email = (data.get("email") or "").strip().lower()
    address = (data.get("default_address") or "").strip()
    password = data.get("password") or ""
    confirm_password = data.get("confirm_password") or password

    if len(name) < 2 or not is_valid_mobile(mobile) or not is_valid_email(email):
        return jsonify({"error": "Provide valid name, mobile number, and email address."}), 400
    pw_err = validate_password_strength(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400
    if password != confirm_password:
        return jsonify({"error": "Passwords do not match."}), 400

    db = get_db()
    now = utc_now_iso()
    pw_hash = hash_password(password)

    existing_user = db.query_one(
        "SELECT id FROM users WHERE LOWER(email) = ? OR mobile = ?", (email, mobile)
    )
    if existing_user:
        return jsonify({"error": "An account with this email or mobile number already exists."}), 409

    try:
        user_id = db.insert(
            """
            INSERT INTO users (
                unique_uid, name, email, mobile, password_hash, role, is_active, email_verified, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'CUSTOMER', 1, 0, ?, ?)
            """,
            (generate_uid("USR"), name, email, mobile, pw_hash, now, now),
        )

        existing_customers = db.query_all("SELECT * FROM customers")
        customer = next((c for c in existing_customers if mobiles_match(c["mobile"], mobile)), None)
        if customer:
            customer_id = customer["id"]
            db.execute(
                "UPDATE customers SET user_id = ?, name = ?, email = ?, default_address = ?, updated_at = ? WHERE id = ?",
                (user_id, name, email, address or customer["default_address"], now, customer_id),
            )
        else:
            customer_id = db.insert(
                """
                INSERT INTO customers (user_id, customer_uid, name, mobile, email, default_address, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (user_id, generate_uid("CUS"), name, mobile, email, address, now, now),
            )

        if address:
            db.execute(
                "INSERT INTO customer_addresses (customer_id, label, address_line, is_default, created_at) VALUES (?, 'Home', ?, 1, ?)",
                (customer_id, address, now),
            )

        _push_notification(
            db,
            customer_id=customer_id,
            user_id=user_id,
            title="Welcome to DRY WASH",
            message="Your DRY WASH customer account is active. Track pickups and invoices anytime.",
            email_to=email,
        )
        db.commit()
    except Exception:
        db.rollback()
        return jsonify({"error": "Unable to create customer account."}), 500

    session["customer_id"] = customer_id
    session["customer_user_id"] = user_id
    session["customer_name"] = name
    session["customer_role"] = "CUSTOMER"
    csrf_token = get_csrf_token()
    return jsonify({"message": "Customer account created successfully.", "csrf_token": csrf_token}), 201


@api_bp.post("/account/login")
def account_login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("identifier") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Email/mobile and password are required."}), 400

    db = get_db()
    customers_users = db.query_all("SELECT * FROM users WHERE role = 'CUSTOMER' AND is_active = 1")
    user = next(
        (
            u
            for u in customers_users
            if u["email"].lower() == identifier.lower() or mobiles_match(u["mobile"], identifier)
        ),
        None,
    )
    if not user or not verify_password(user["password_hash"], password):
        return jsonify({"error": "Invalid customer credentials."}), 401

    customer = db.query_one("SELECT * FROM customers WHERE user_id = ?", (user["id"],))
    if not customer:
        return jsonify({"error": "Customer profile missing."}), 404

    session["customer_id"] = customer["id"]
    session["customer_user_id"] = user["id"]
    session["customer_name"] = user["name"]
    session["customer_role"] = "CUSTOMER"
    csrf_token = get_csrf_token()
    return jsonify({"message": "Signed in successfully.", "csrf_token": csrf_token})


@api_bp.post("/account/logout")
@role_required(("CUSTOMER",))
def account_logout():
    for key in ("customer_id", "customer_user_id", "customer_name", "customer_role"):
        session.pop(key, None)
    return jsonify({"message": "Signed out."})


@api_bp.get("/account/me")
@role_required(("CUSTOMER",))
def account_me():
    db = get_db()
    cid = session["customer_id"]
    customer = db.query_one("SELECT * FROM customers WHERE id = ?", (cid,))
    if not customer:
        return jsonify({"error": "Customer not found."}), 404

    orders = db.query_all(
        "SELECT * FROM bookings WHERE customer_id = ? ORDER BY created_at DESC, id DESC", (cid,)
    )
    addresses = db.query_all(
        "SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC",
        (cid,),
    )
    notifications = db.query_all(
        "SELECT * FROM notifications WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT 30",
        (cid,),
    )
    enriched_orders = [_enrich_booking(db, b, include_qr=False) for b in orders]
    active_orders = [o for o in enriched_orders if o["status"] not in ("Delivered", "Cancelled")]

    return jsonify(
        {
            "customer": customer,
            "addresses": addresses,
            "orders": enriched_orders,
            "active_orders": active_orders,
            "notifications": notifications,
        }
    )


@api_bp.patch("/account/profile")
@role_required(("CUSTOMER",))
def account_update_profile():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    default_address = (data.get("default_address") or "").strip()

    if len(name) < 2 or not is_valid_email(email):
        return jsonify({"error": "Please enter a valid name and email."}), 400

    db = get_db()
    now = utc_now_iso()
    db.execute(
        "UPDATE customers SET name = ?, email = ?, default_address = ?, updated_at = ? WHERE id = ?",
        (name, email, default_address, now, session["customer_id"]),
    )
    db.execute(
        "UPDATE users SET name = ?, email = ?, updated_at = ? WHERE id = ?",
        (name, email, now, session["customer_user_id"]),
    )
    db.commit()
    session["customer_name"] = name
    return jsonify({"message": "Profile updated."})


@api_bp.post("/account/addresses")
@role_required(("CUSTOMER",))
def account_add_address():
    data = request.get_json(silent=True) or {}
    label = (data.get("label") or "Home").strip()
    address_line = (data.get("address_line") or "").strip()
    lat = data.get("latitude")
    lng = data.get("longitude")
    is_default = 1 if data.get("is_default") else 0

    if len(address_line) < 8:
        return jsonify({"error": "Enter a complete address (at least 8 characters)."}), 400

    db = get_db()
    cid = session["customer_id"]
    if is_default:
        db.execute("UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?", (cid,))
        db.execute("UPDATE customers SET default_address = ?, updated_at = ? WHERE id = ?", (address_line, utc_now_iso(), cid))

    aid = db.insert(
        """
        INSERT INTO customer_addresses (customer_id, label, address_line, latitude, longitude, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cid,
            label,
            address_line,
            float(lat) if lat not in (None, "") else None,
            float(lng) if lng not in (None, "") else None,
            is_default,
            utc_now_iso(),
        ),
    )
    db.commit()
    return jsonify({"message": "Saved address added.", "address": db.query_one("SELECT * FROM customer_addresses WHERE id = ?", (aid,))}), 201


@api_bp.delete("/account/addresses/<int:addr_id>")
@role_required(("CUSTOMER",))
def account_delete_address(addr_id: int):
    db = get_db()
    db.execute(
        "DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?",
        (addr_id, session["customer_id"]),
    )
    db.commit()
    return jsonify({"message": "Address removed."})


@api_bp.post("/account/notifications/read")
@role_required(("CUSTOMER",))
def mark_notifications_read():
    db = get_db()
    db.execute("UPDATE notifications SET is_read = 1 WHERE customer_id = ?", (session["customer_id"],))
    db.commit()
    return jsonify({"message": "Notifications marked as read."})


# -------------------- ADMIN / OWNER / STAFF APIs --------------------


@api_bp.post("/admin/login")
def admin_login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Email/mobile and password are required."}), 400

    db = get_db()
    staff_users = db.query_all(
        "SELECT * FROM users WHERE role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF') AND is_active = 1"
    )
    user = next(
        (
            u
            for u in staff_users
            if u["email"].lower() == identifier.lower()
            or mobiles_match(u["mobile"], identifier)
            or u["unique_uid"].lower() == identifier.lower()
        ),
        None,
    )
    if not user or not verify_password(user["password_hash"], password):
        return jsonify({"error": "Invalid credentials."}), 401

    session["admin_user_id"] = user["id"]
    session["admin_uid"] = user["unique_uid"]
    session["admin_name"] = user["name"]
    session["admin_email"] = user["email"]
    session["admin_role"] = user["role"]
    session.permanent = True
    csrf_token = get_csrf_token()

    return jsonify(
        {
            "message": "Signed in successfully.",
            "admin": {
                "uid": user["unique_uid"],
                "name": user["name"],
                "email": user["email"],
                "role": user["role"],
            },
            "csrf_token": csrf_token,
        }
    )


@api_bp.post("/admin/logout")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_logout():
    for key in ("admin_user_id", "admin_uid", "admin_name", "admin_email", "admin_role"):
        session.pop(key, None)
    return jsonify({"message": "Signed out from Admin Portal."})


@api_bp.get("/admin/overview")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_overview():
    db = get_db()
    bookings = db.query_all("SELECT * FROM bookings")
    orders = db.query_all("SELECT * FROM orders")
    order_map = {o["booking_pk"]: o for o in orders}
    today_prefix = utc_now_iso()[:10]

    processing_stages = {
        "Pickup Scheduled",
        "Clothes Received",
        "Cleaning in Progress",
        "Quality Check",
    }

    total_orders = len(bookings)
    new_bookings = sum(
        1 for b in bookings if b["status"] == "Booking Received" and str(b["created_at"]).startswith(today_prefix)
    )
    pending_orders = sum(1 for b in bookings if b["status"] == "Booking Received")
    processing_orders = sum(1 for b in bookings if b["status"] in processing_stages)
    ready_for_delivery = sum(1 for b in bookings if b["status"] == "Ready for Delivery")
    completed_orders = sum(1 for b in bookings if b["status"] == "Delivered")
    cancelled_orders = sum(1 for b in bookings if b["status"] == "Cancelled")

    active_bookings = [b for b in bookings if b["status"] != "Cancelled"]
    total_revenue = round(sum(float(b["total_amount"]) for b in active_bookings), 2)
    paid_revenue = round(
        sum(
            float(b["total_amount"])
            for b in active_bookings
            if order_map.get(b["id"], {}).get("payment_status") == "Paid"
        ),
        2,
    )
    pending_revenue = round(total_revenue - paid_revenue, 2)

    rev_by_service = db.query_all(
        """
        SELECT bi.service_name,
               COALESCE(SUM(bi.quantity), 0) AS total_units,
               COALESCE(SUM(bi.line_total), 0) AS revenue
        FROM booking_items bi
        JOIN bookings b ON b.id = bi.booking_pk
        WHERE b.status != 'Cancelled'
        GROUP BY bi.service_name
        ORDER BY revenue DESC
        """
    )

    rev_by_payment = {}
    for b in active_bookings:
        pm = order_map.get(b["id"], {}).get("payment_method", "Cash on Delivery")
        rev_by_payment[pm] = round(rev_by_payment.get(pm, 0.0) + float(b["total_amount"]), 2)

    daily_revenue = []
    for offset in range(6, -1, -1):
        day_str = (date.today() - timedelta(days=offset)).isoformat()
        day_total = round(
            sum(float(b["total_amount"]) for b in active_bookings if str(b["created_at"]).startswith(day_str)),
            2,
        )
        day_count = sum(1 for b in bookings if str(b["created_at"]).startswith(day_str))
        daily_revenue.append({"date": day_str, "revenue": day_total, "orders": day_count})

    total_customers = db.query_one("SELECT COUNT(*) AS cnt FROM customers")["cnt"]
    unread_messages = db.query_one(
        "SELECT COUNT(*) AS cnt FROM contact_messages WHERE status = 'New'"
    )["cnt"]

    return jsonify(
        {
            "metrics": {
                "total_orders": total_orders,
                "new_bookings": new_bookings,
                "pending_orders": pending_orders,
                "processing_orders": processing_orders,
                "ready_for_delivery": ready_for_delivery,
                "completed_orders": completed_orders,
                "cancelled_orders": cancelled_orders,
                "total_customers": total_customers,
                "total_revenue": total_revenue,
                "paid_revenue": paid_revenue,
                "pending_revenue": pending_revenue,
                "unread_messages": unread_messages,
            },
            "revenue_by_service": rev_by_service,
            "revenue_by_payment_method": [
                {"method": k, "revenue": v} for k, v in rev_by_payment.items()
            ],
            "daily_revenue": daily_revenue,
        }
    )


@api_bp.get("/admin/bookings")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_list_bookings():
    db = get_db()
    q = (request.args.get("q") or "").strip().lower()
    status_filter = (request.args.get("status") or "").strip()
    payment_filter = (request.args.get("payment_status") or "").strip()
    date_filter = (request.args.get("pickup_date") or "").strip()

    sql = """
        SELECT b.*
        FROM bookings b
        JOIN orders o ON o.booking_pk = b.id
        WHERE 1=1
    """
    params = []

    if status_filter:
        if status_filter == "__processing__":
            sql += " AND b.status IN ('Pickup Scheduled', 'Clothes Received', 'Cleaning in Progress', 'Quality Check')"
        else:
            sql += " AND b.status = ?"
            params.append(status_filter)

    if payment_filter:
        sql += " AND o.payment_status = ?"
        params.append(payment_filter)

    if date_filter:
        sql += " AND b.pickup_date = ?"
        params.append(date_filter)

    if q:
        like_q = f"%{q}%"
        sql += (
            " AND (LOWER(b.booking_id) LIKE ? OR LOWER(b.customer_name) LIKE ? "
            "OR LOWER(b.mobile) LIKE ? OR LOWER(b.email) LIKE ? OR LOWER(b.service_summary) LIKE ?)"
        )
        params.extend([like_q, like_q, like_q, like_q, like_q])

    sql += " ORDER BY b.created_at DESC, b.id DESC"
    rows = db.query_all(sql, tuple(params))
    return jsonify({"bookings": [_enrich_booking(db, b, include_qr=False) for b in rows]})


@api_bp.get("/admin/bookings/<booking_id>")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_get_booking(booking_id: str):
    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    return jsonify({"booking": _enrich_booking(db, booking)})


@api_bp.patch("/admin/bookings/<booking_id>")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_update_booking(booking_id: str):
    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    order_row = db.query_one("SELECT * FROM orders WHERE booking_pk = ?", (booking["id"],))
    assign_row = db.query_one("SELECT * FROM pickup_delivery_assignments WHERE booking_pk = ?", (booking["id"],))
    data = request.get_json(silent=True) or {}
    now = utc_now_iso()
    actor = f"{session.get('admin_name', 'Admin')} ({session.get('admin_role')})"

    action = (data.get("action") or "").strip().lower()
    new_status = (data.get("status") or "").strip()
    status_note = (data.get("status_note") or "").strip()

    if action == "accept":
        new_status = "Pickup Scheduled"
        if not status_note:
            status_note = "Booking accepted by DRY WASH team; pickup scheduled."
    elif action == "reject":
        new_status = "Cancelled"
        if not status_note:
            status_note = "Booking declined / cancelled by DRY WASH team."

    if new_status and new_status not in ALL_STATUSES:
        return jsonify({"error": f"Invalid status '{new_status}'."}), 400

    payment_status = data.get("payment_status", order_row["payment_status"])
    if payment_status not in {"Unpaid", "Paid", "Refunded"}:
        return jsonify({"error": "Invalid payment status."}), 400

    payment_method = (data.get("payment_method") or order_row["payment_method"]).strip()
    assigned_staff = (
        data["assigned_staff"].strip()
        if "assigned_staff" in data and data["assigned_staff"] is not None
        else (assign_row["staff_name"] if assign_row else "")
    )
    pickup_slot_confirmed = (
        data["pickup_slot_confirmed"].strip()
        if "pickup_slot_confirmed" in data and data["pickup_slot_confirmed"] is not None
        else (assign_row["pickup_slot_confirmed"] if assign_row else booking["pickup_time"])
    )
    delivery_slot_confirmed = (
        data["delivery_slot_confirmed"].strip()
        if "delivery_slot_confirmed" in data and data["delivery_slot_confirmed"] is not None
        else (assign_row["delivery_slot_confirmed"] if assign_row else "")
    )
    admin_notes = (
        data["admin_notes"].strip()
        if "admin_notes" in data and data["admin_notes"] is not None
        else order_row["admin_notes"]
    )

    final_status = new_status or booking["status"]

    try:
        db.execute(
            "UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?",
            (final_status, now, booking["id"]),
        )
        db.execute(
            """
            UPDATE orders
            SET current_stage = ?, payment_status = ?, payment_method = ?, admin_notes = ?, updated_at = ?
            WHERE booking_pk = ?
            """,
            (final_status, payment_status, payment_method, admin_notes, now, booking["id"]),
        )
        db.execute(
            "UPDATE invoices SET payment_status = ? WHERE booking_pk = ?",
            (payment_status, booking["id"]),
        )
        db.execute(
            """
            UPDATE pickup_delivery_assignments
            SET staff_name = ?, pickup_slot_confirmed = ?, delivery_slot_confirmed = ?, updated_at = ?
            WHERE booking_pk = ?
            """,
            (assigned_staff, pickup_slot_confirmed, delivery_slot_confirmed, now, booking["id"]),
        )

        if new_status and new_status != booking["status"]:
            note_text = status_note or f"Status updated to {new_status}."
            db.execute(
                "INSERT INTO order_status_history (booking_pk, status, note, updated_by, created_at) VALUES (?, ?, ?, ?, ?)",
                (booking["id"], new_status, note_text, actor, now),
            )
            _push_notification(
                db,
                customer_id=booking["customer_id"],
                booking_id=booking["booking_id"],
                title=f"Order Update: {new_status}",
                message=f"Booking {booking['booking_id']} is now '{new_status}'. {note_text}",
                email_to=booking["email"],
            )
        elif status_note:
            db.execute(
                "INSERT INTO order_status_history (booking_pk, status, note, updated_by, created_at) VALUES (?, ?, ?, ?, ?)",
                (booking["id"], final_status, status_note, actor, now),
            )

        db.commit()
    except Exception as exc:
        db.rollback()
        current_app.logger.exception("Admin update error: %s", exc)
        return jsonify({"error": "Failed to update booking."}), 500

    updated = db.query_one("SELECT * FROM bookings WHERE id = ?", (booking["id"],))
    return jsonify(
        {
            "message": f"Booking {updated['booking_id']} updated.",
            "booking": _enrich_booking(db, updated),
        }
    )


@api_bp.get("/admin/payments")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_list_payments():
    db = get_db()
    rows = db.query_all(
        """
        SELECT p.*, b.customer_name, b.mobile, b.status AS order_status
        FROM payments p
        JOIN bookings b ON b.id = p.booking_pk
        ORDER BY p.created_at DESC, p.id DESC
        """
    )
    return jsonify({"transactions": rows})


@api_bp.post("/admin/payments/<booking_id>/record")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_record_payment(booking_id: str):
    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    data = request.get_json(silent=True) or {}
    payment_status = data.get("payment_status", "Paid")
    payment_method = (data.get("payment_method") or "UPI").strip()
    txn_ref = (data.get("transaction_ref") or generate_transaction_ref()).strip()

    if payment_status not in {"Unpaid", "Paid", "Refunded"}:
        return jsonify({"error": "Invalid payment status."}), 400

    now = utc_now_iso()
    db.execute(
        "UPDATE orders SET payment_status = ?, payment_method = ?, payment_reference = ?, updated_at = ? WHERE booking_pk = ?",
        (payment_status, payment_method, txn_ref, now, booking["id"]),
    )
    db.execute(
        "UPDATE invoices SET payment_status = ? WHERE booking_pk = ?",
        (payment_status, booking["id"]),
    )
    db.execute(
        """
        INSERT INTO payments (
            booking_pk, booking_id, transaction_ref, payment_method, gateway,
            gateway_order_id, amount, status, paid_at, created_at
        ) VALUES (?, ?, ?, ?, 'admin_recorded', ?, ?, ?, ?, ?)
        """,
        (
            booking["id"],
            booking["booking_id"],
            txn_ref,
            payment_method,
            f"ADM-{booking['booking_id']}",
            float(booking["total_amount"]),
            payment_status,
            now if payment_status == "Paid" else "",
            now,
        ),
    )
    _push_notification(
        db,
        customer_id=booking["customer_id"],
        booking_id=booking["booking_id"],
        title="Payment Status Updated",
        message=f"Payment for {booking['booking_id']} marked as {payment_status} ({payment_method}). Ref: {txn_ref}",
        email_to=booking["email"],
    )
    db.commit()
    return jsonify({"message": f"Payment recorded for {booking['booking_id']} ({payment_status})."})


@api_bp.get("/admin/reports/export")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_export_csv():
    db = get_db()
    rows = db.query_all(
        """
        SELECT b.*, o.payment_method, o.payment_status, i.invoice_number
        FROM bookings b
        JOIN orders o ON o.booking_pk = b.id
        LEFT JOIN invoices i ON i.booking_pk = b.id
        ORDER BY b.created_at DESC
        """
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Booking ID",
            "Invoice Number",
            "Customer Name",
            "Mobile",
            "Email",
            "Services",
            "Quantity",
            "Pickup Date",
            "Pickup Time",
            "Delivery Preference",
            "Status",
            "Payment Method",
            "Payment Status",
            "Total Amount",
            "Created At",
        ]
    )
    for b in rows:
        writer.writerow(
            [
                b["booking_id"],
                b.get("invoice_number") or "",
                b["customer_name"],
                b["mobile"],
                b["email"],
                b["service_summary"],
                b["total_quantity"],
                b["pickup_date"],
                b["pickup_time"],
                b["delivery_preference"],
                b["status"],
                b["payment_method"],
                b["payment_status"],
                b["total_amount"],
                b["created_at"],
            ]
        )
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=dry_wash_operations_report.csv"},
    )


@api_bp.get("/admin/customers")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_list_customers():
    db = get_db()
    q = (request.args.get("q") or "").strip().lower()
    sql = """
        SELECT c.*,
               COUNT(b.id) AS order_count,
               COALESCE(SUM(CASE WHEN b.status != 'Cancelled' THEN b.total_amount ELSE 0 END), 0) AS total_spent,
               MAX(b.created_at) AS last_order_at
        FROM customers c
        LEFT JOIN bookings b ON b.customer_id = c.id
        WHERE 1=1
    """
    params = []
    if q:
        like_q = f"%{q}%"
        sql += " AND (LOWER(c.name) LIKE ? OR LOWER(c.mobile) LIKE ? OR LOWER(c.email) LIKE ?)"
        params.extend([like_q, like_q, like_q])
    sql += " GROUP BY c.id ORDER BY last_order_at DESC, c.id DESC"
    return jsonify({"customers": db.query_all(sql, tuple(params))})


@api_bp.get("/admin/customers/<int:customer_id>")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_get_customer(customer_id: int):
    db = get_db()
    customer = db.query_one("SELECT * FROM customers WHERE id = ?", (customer_id,))
    if not customer:
        return jsonify({"error": "Customer not found."}), 404
    bookings = db.query_all(
        "SELECT * FROM bookings WHERE customer_id = ? ORDER BY created_at DESC", (customer_id,)
    )
    return jsonify(
        {
            "customer": customer,
            "bookings": [_enrich_booking(db, b, include_qr=False) for b in bookings],
        }
    )


# -------------------- SERVICES & PRICING CRUD --------------------


@api_bp.get("/admin/services")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_list_services():
    db = get_db()
    return jsonify({"services": _active_services_with_pricing(db, include_inactive=True)})


@api_bp.post("/admin/services")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_create_service():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    category = (data.get("category") or "Specialty Care").strip()
    tagline = (data.get("tagline") or "").strip()
    description = (data.get("description") or tagline).strip()
    unit = (data.get("unit") or "per piece").strip()
    turnaround = (data.get("turnaround") or "48 Hours").strip()
    badge = (data.get("badge") or "").strip()
    image_url = (data.get("image_url") or "/images/service-wash-fold.jpg").strip()

    try:
        price = float(data.get("price") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Price must be numeric."}), 400

    if len(name) < 2 or price <= 0:
        return jsonify({"error": "Service name and positive price are required."}), 400

    slug_base = "-".join(ch for ch in name.lower().split() if ch)
    slug = "".join(c for c in slug_base if c.isalnum() or c == "-") or generate_uid("svc").lower()

    db = get_db()
    if db.query_one("SELECT id FROM services WHERE slug = ?", (slug,)):
        slug = f"{slug}-{secrets.token_hex(2)}"

    now = utc_now_iso()
    sid = db.insert(
        """
        INSERT INTO services (
            slug, name, category, tagline, description, unit, turnaround,
            image_url, badge, is_active, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 99, ?, ?)
        """,
        (slug, name, category, tagline or name, description or name, unit, turnaround, image_url, badge, now, now),
    )
    db.execute(
        """
        INSERT INTO pricing (service_id, base_price, express_multiplier, currency, updated_by, updated_at)
        VALUES (?, ?, 1.5, 'INR', ?, ?)
        """,
        (sid, round(price, 2), session.get("admin_name", "Admin"), now),
    )
    db.commit()
    created = db.query_one(
        "SELECT s.*, p.base_price AS price FROM services s JOIN pricing p ON p.service_id = s.id WHERE s.id = ?",
        (sid,),
    )
    return jsonify({"message": f"Service '{name}' added.", "service": created}), 201


@api_bp.patch("/admin/services/<int:service_id>")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_update_service(service_id: int):
    db = get_db()
    svc = db.query_one(
        "SELECT s.*, p.base_price AS price FROM services s JOIN pricing p ON p.service_id = s.id WHERE s.id = ?",
        (service_id,),
    )
    if not svc:
        return jsonify({"error": "Service not found."}), 404

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or svc["name"]).strip()
    category = (data.get("category") or svc["category"]).strip()
    tagline = (data.get("tagline") or svc["tagline"]).strip()
    description = (data.get("description") or svc["description"]).strip()
    unit = (data.get("unit") or svc["unit"]).strip()
    turnaround = (data.get("turnaround") or svc["turnaround"]).strip()
    is_active = 1 if bool(data.get("is_active", svc["is_active"])) else 0

    try:
        price = float(data.get("price", svc["price"]))
    except (TypeError, ValueError):
        return jsonify({"error": "Price must be a valid number."}), 400
    if price <= 0:
        return jsonify({"error": "Price must be greater than zero."}), 400

    now = utc_now_iso()
    db.execute(
        """
        UPDATE services
        SET name = ?, category = ?, tagline = ?, description = ?, unit = ?, turnaround = ?, is_active = ?, updated_at = ?
        WHERE id = ?
        """,
        (name, category, tagline, description, unit, turnaround, is_active, now, service_id),
    )
    db.execute(
        "UPDATE pricing SET base_price = ?, updated_by = ?, updated_at = ? WHERE service_id = ?",
        (round(price, 2), session.get("admin_name", "Admin"), now, service_id),
    )
    db.commit()
    updated = db.query_one(
        "SELECT s.*, p.base_price AS price FROM services s JOIN pricing p ON p.service_id = s.id WHERE s.id = ?",
        (service_id,),
    )
    return jsonify({"message": f"{updated['name']} updated.", "service": updated})


@api_bp.delete("/admin/services/<int:service_id>")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_delete_service(service_id: int):
    db = get_db()
    svc = db.query_one("SELECT id, name FROM services WHERE id = ?", (service_id,))
    if not svc:
        return jsonify({"error": "Service not found."}), 404
    db.execute("DELETE FROM services WHERE id = ?", (service_id,))
    db.commit()
    return jsonify({"message": f"Service '{svc['name']}' deleted."})


# -------------------- STAFF ACCOUNTS & PERMISSIONS --------------------


@api_bp.get("/admin/staff")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_list_staff():
    db = get_db()
    rows = db.query_all(
        """
        SELECT u.id, u.unique_uid, u.name, u.email, u.mobile, u.role, u.is_active, u.created_at,
               sp.staff_uid, sp.department, sp.permissions_json, sp.is_available
        FROM users u
        LEFT JOIN staff_profiles sp ON sp.user_id = u.id
        WHERE u.role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF')
        ORDER BY u.id ASC
        """
    )
    return jsonify({"staff": rows})


@api_bp.post("/admin/staff")
@role_required(("SUPER_ADMIN",))
def admin_create_staff():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    mobile = normalize_mobile(data.get("mobile") or "")
    role = (data.get("role") or "STAFF").strip().upper()
    department = (data.get("department") or "Pickup & Delivery").strip()
    password = data.get("password") or ""

    if role not in {"ADMIN", "STAFF"}:
        return jsonify({"error": "Role must be ADMIN or STAFF (only one SUPER_ADMIN allowed)."}), 400
    if len(name) < 2 or not is_valid_email(email) or not is_valid_mobile(mobile):
        return jsonify({"error": "Valid name, email, and mobile are required."}), 400
    pw_err = validate_password_strength(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    db = get_db()
    if db.query_one("SELECT id FROM users WHERE LOWER(email) = ? OR mobile = ?", (email, mobile)):
        return jsonify({"error": "Email or mobile already registered."}), 409

    now = utc_now_iso()
    uid = generate_uid("USR")
    staff_uid = generate_uid("STF")
    perms = json.dumps(data.get("permissions") or ["orders:read", "orders:update"])

    user_id = db.insert(
        """
        INSERT INTO users (unique_uid, name, email, mobile, password_hash, role, is_active, email_verified, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
        """,
        (uid, name, email, mobile, hash_password(password), role, now, now),
    )
    db.execute(
        """
        INSERT INTO staff_profiles (user_id, staff_uid, department, permissions_json, is_available, created_at)
        VALUES (?, ?, ?, ?, 1, ?)
        """,
        (user_id, staff_uid, department, perms, now),
    )
    db.commit()
    return jsonify({"message": f"{role} account created for {name}.", "staff_uid": staff_uid}), 201


@api_bp.patch("/admin/staff/<int:user_id>")
@role_required(("SUPER_ADMIN",))
def admin_update_staff(user_id: int):
    db = get_db()
    target = db.query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    if not target:
        return jsonify({"error": "Staff user not found."}), 404
    if target["role"] == "SUPER_ADMIN":
        return jsonify({"error": "Cannot modify or disable the SUPER_ADMIN owner account here."}), 403

    data = request.get_json(silent=True) or {}
    role = (data.get("role") or target["role"]).strip().upper()
    if role not in {"ADMIN", "STAFF"}:
        return jsonify({"error": "Role must be ADMIN or STAFF."}), 400
    is_active = 1 if bool(data.get("is_active", target["is_active"])) else 0
    department = (data.get("department") or "Pickup & Delivery").strip()

    db.execute(
        "UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE id = ?",
        (role, is_active, utc_now_iso(), user_id),
    )
    db.execute(
        "UPDATE staff_profiles SET department = ? WHERE user_id = ?",
        (department, user_id),
    )
    db.commit()
    return jsonify({"message": f"Updated {target['name']} ({role})."})


# -------------------- BUSINESS SETTINGS --------------------


@api_bp.get("/admin/settings")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_get_settings():
    db = get_db()
    return jsonify(
        {
            "settings": get_business_settings(db),
            "providers": {
                "smtp_configured": smtp_configured(),
                "whatsapp_api_configured": whatsapp_api_configured(),
                "gateway_live_key_configured": bool(current_app.config.get("PAYMENT_GATEWAY_KEY_ID")),
            },
        }
    )


@api_bp.patch("/admin/settings")
@role_required(("SUPER_ADMIN",))
def admin_update_settings():
    data = request.get_json(silent=True) or {}
    allowed_keys = {
        "operating_hours",
        "tax_rate_percent",
        "upi_vpa",
        "business_address",
        "business_phone",
        "business_email",
    }
    db = get_db()
    now = utc_now_iso()
    actor = session.get("admin_name", "SUPER_ADMIN")
    for k, v in data.items():
        if k in allowed_keys:
            db.execute(
                "UPDATE business_settings SET setting_value = ?, updated_by = ?, updated_at = ? WHERE setting_key = ?",
                (str(v).strip(), actor, now, k),
            )
    db.commit()
    return jsonify({"message": "Business settings saved.", "settings": get_business_settings(db)})


# -------------------- COUPONS & CONTACT INBOX --------------------


@api_bp.get("/admin/coupons")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_list_coupons():
    db = get_db()
    return jsonify({"coupons": db.query_all("SELECT * FROM coupons ORDER BY id ASC")})


@api_bp.post("/admin/coupons")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_create_coupon():
    data = request.get_json(silent=True) or {}
    code = (data.get("code") or "").strip().upper()
    title = (data.get("title") or "").strip()
    discount_type = (data.get("discount_type") or "percent").strip()
    try:
        discount_value = float(data.get("discount_value") or 0)
        min_order_amount = float(data.get("min_order_amount") or 0)
        max_discount = float(data.get("max_discount") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid coupon values."}), 400

    if len(code) < 3 or not code.isalnum() or not title or discount_value <= 0 or discount_type not in {"percent", "fixed"}:
        return jsonify({"error": "Provide a valid alphanumeric code, title, and discount value."}), 400

    db = get_db()
    if db.query_one("SELECT id FROM coupons WHERE UPPER(code) = ?", (code,)):
        return jsonify({"error": f"Coupon {code} already exists."}), 409

    cid = db.insert(
        """
        INSERT INTO coupons (code, title, description, discount_type, discount_value, min_order_amount, max_discount, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
        """,
        (code, title, title, discount_type, discount_value, min_order_amount, max_discount, utc_now_iso()),
    )
    db.commit()
    return jsonify({"message": f"Coupon {code} created.", "coupon": db.query_one("SELECT * FROM coupons WHERE id = ?", (cid,))}), 201


@api_bp.patch("/admin/coupons/<int:coupon_id>")
@role_required(("SUPER_ADMIN", "ADMIN"))
def admin_update_coupon(coupon_id: int):
    db = get_db()
    coupon = db.query_one("SELECT * FROM coupons WHERE id = ?", (coupon_id,))
    if not coupon:
        return jsonify({"error": "Coupon not found."}), 404
    data = request.get_json(silent=True) or {}
    is_active = 1 if bool(data.get("is_active", coupon["is_active"])) else 0
    db.execute("UPDATE coupons SET is_active = ? WHERE id = ?", (is_active, coupon_id))
    db.commit()
    return jsonify({"message": f"Coupon {coupon['code']} updated."})


@api_bp.get("/admin/messages")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_list_messages():
    db = get_db()
    return jsonify({"messages": db.query_all("SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC")})


@api_bp.patch("/admin/messages/<int:msg_id>")
@role_required(("SUPER_ADMIN", "ADMIN", "STAFF"))
def admin_update_message(msg_id: int):
    db = get_db()
    msg = db.query_one("SELECT * FROM contact_messages WHERE id = ?", (msg_id,))
    if not msg:
        return jsonify({"error": "Message not found."}), 404
    data = request.get_json(silent=True) or {}
    status = data.get("status", msg["status"])
    if status not in {"New", "Reviewed", "Resolved"}:
        return jsonify({"error": "Invalid status."}), 400
    db.execute("UPDATE contact_messages SET status = ? WHERE id = ?", (status, msg_id))
    db.commit()
    return jsonify({"message": "Message updated."})
