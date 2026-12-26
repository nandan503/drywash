import html
import json
from pathlib import Path
from flask import Blueprint, Response, abort, current_app, redirect, render_template, request, send_from_directory, session, url_for

from .auth import (
    admin_page_required,
    customer_page_required,
    get_csrf_token,
    is_admin_authenticated,
    is_customer_authenticated,
)
from .db import get_business_settings, get_db, super_admin_exists
from .qr import generate_qr_svg
from .utils import (
    DELIVERY_FEES,
    ORDER_STAGES,
    PAYMENT_METHODS,
    PICKUP_TIME_SLOTS,
    build_upi_uri,
    build_whatsapp_url,
    format_booking_whatsapp_message,
    mobiles_match,
)

pages_bp = Blueprint("pages", __name__)


def _active_services(db):
    return db.query_all(
        """
        SELECT s.*, p.base_price AS price, p.express_multiplier, p.currency
        FROM services s
        JOIN pricing p ON p.service_id = s.id
        WHERE s.is_active = 1
        ORDER BY s.sort_order ASC, s.id ASC
        """
    )


def _spa_index_path() -> Path | None:
    dist_dir = current_app.config.get("FRONTEND_DIST_DIR")
    base = Path(dist_dir) if dist_dir else Path(current_app.root_path).parent / "frontend" / "dist"
    index_path = base / "index.html"
    return index_path if index_path.is_file() else None


def _serve_spa(
    *,
    status: int = 200,
    page_title: str = "",
    extra_text: str = "",
    cache_control: str = "no-cache",
) -> Response | None:
    """Serve the built React SPA with escaped SSR business metadata fallback."""
    index_path = _spa_index_path()
    if index_path is None:
        return None

    doc = index_path.read_text(encoding="utf-8")
    settings: dict[str, str] = {}
    try:
        settings = get_business_settings(get_db())
    except Exception:
        pass

    brand = settings.get("business_name") or current_app.config["BUSINESS_NAME"]
    owner = settings.get("owner_name") or current_app.config["OWNER_NAME"]
    email = settings.get("business_email") or current_app.config["BUSINESS_EMAIL"]
    phone = settings.get("business_phone") or current_app.config["BUSINESS_PHONE"]
    address = settings.get("business_address") or current_app.config["BUSINESS_ADDRESS"]
    maps_url = settings.get("google_maps_url") or current_app.config["GOOGLE_MAPS_URL"]
    wa_url = settings.get("whatsapp_url") or current_app.config["WHATSAPP_URL"]
    hours = settings.get("operating_hours") or "Mon–Sun: 7:30 AM – 9:30 PM"

    if page_title:
        escaped_title = html.escape(page_title)
        if "<title>" in doc and "</title>" in doc:
            start = doc.index("<title>")
            end = doc.index("</title>") + len("</title>")
            doc = f"{doc[:start]}<title>{escaped_title}</title>{doc[end:]}"

    json_ld = json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "DryCleaningOrLaundry",
            "name": brand,
            "founder": owner,
            "telephone": phone,
            "email": email,
            "address": address,
            "hasMap": maps_url,
            "sameAs": [wa_url],
            "openingHours": hours,
        },
        ensure_ascii=False,
    ).replace("<", "\\u003c")

    head_meta = (
        f'<meta name="dry-wash:brand" content="{html.escape(brand, quote=True)}" />'
        f'<meta name="dry-wash:owner" content="{html.escape(owner, quote=True)}" />'
        f'<meta name="dry-wash:email" content="{html.escape(email, quote=True)}" />'
        f'<meta name="dry-wash:phone" content="{html.escape(phone, quote=True)}" />'
        f'<meta name="dry-wash:address" content="{html.escape(address, quote=True)}" />'
        f'<meta name="dry-wash:maps" content="{html.escape(maps_url, quote=True)}" />'
        f'<script type="application/ld+json">{json_ld}</script>'
    )
    if "</head>" in doc:
        doc = doc.replace("</head>", f"{head_meta}\n  </head>", 1)

    extra_html = f"<p>{html.escape(extra_text)}</p>" if extra_text else ""
    noscript_block = (
        f'<noscript><div style="padding:24px;font-family:sans-serif">'
        f"<h1>{html.escape(brand)} — Premium Laundry &amp; Garment Care</h1>"
        f"<p>Owner: {html.escape(owner)} | Phone: {html.escape(phone)} | Email: {html.escape(email)}</p>"
        f"<p>{html.escape(address)}</p>"
        f'<p><a href="{html.escape(maps_url, quote=True)}">Google Maps Directions</a> | '
        f'<a href="{html.escape(wa_url, quote=True)}">WhatsApp</a></p>'
        f"{extra_html}"
        f"</div></noscript>"
    )
    if "</body>" in doc:
        doc = doc.replace("</body>", f"{noscript_block}\n  </body>", 1)

    resp = Response(doc, status=status, mimetype="text/html")
    resp.headers["Cache-Control"] = cache_control
    return resp


@pages_bp.get("/")
def home():
    spa = _serve_spa(page_title="DRY WASH — Premium Laundry & Garment Care Services")
    if spa is not None:
        return spa
    db = get_db()
    services = _active_services(db)
    coupons = db.query_all("SELECT * FROM coupons WHERE is_active = 1 ORDER BY id ASC LIMIT 3")
    return render_template("index.html", services=services, coupons=coupons, active_page="home")


@pages_bp.get("/about")
def about():
    spa = _serve_spa(page_title="About Us — DRY WASH")
    if spa is not None:
        return spa
    return render_template("about.html", active_page="about")


@pages_bp.get("/services")
def services():
    spa = _serve_spa(page_title="Services — DRY WASH")
    if spa is not None:
        return spa
    db = get_db()
    return render_template("services.html", services=_active_services(db), active_page="services")


@pages_bp.get("/pricing")
def pricing():
    spa = _serve_spa(page_title="Pricing & Estimator — DRY WASH")
    if spa is not None:
        return spa
    db = get_db()
    coupons = db.query_all("SELECT * FROM coupons WHERE is_active = 1 ORDER BY id ASC")
    return render_template(
        "pricing.html",
        services=_active_services(db),
        coupons=coupons,
        delivery_fees=DELIVERY_FEES,
        active_page="pricing",
    )


@pages_bp.get("/book")
def book():
    spa = _serve_spa(page_title="Book Pickup — DRY WASH")
    if spa is not None:
        return spa
    db = get_db()
    coupons = db.query_all("SELECT * FROM coupons WHERE is_active = 1 ORDER BY id ASC")
    preselected_slug = (request.args.get("service") or "").strip()
    preselected_coupon = (request.args.get("coupon") or "").strip().upper()

    customer_profile = None
    saved_addresses = []
    if is_customer_authenticated():
        cid = session["customer_id"]
        customer_profile = db.query_one(
            "SELECT name, mobile, email, default_address FROM customers WHERE id = ?", (cid,)
        )
        saved_addresses = db.query_all(
            "SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC",
            (cid,),
        )

    return render_template(
        "book.html",
        services=_active_services(db),
        coupons=coupons,
        delivery_fees=DELIVERY_FEES,
        time_slots=PICKUP_TIME_SLOTS,
        payment_methods=PAYMENT_METHODS,
        preselected_slug=preselected_slug,
        preselected_coupon=preselected_coupon,
        customer_profile=customer_profile,
        saved_addresses=saved_addresses,
        active_page="book",
    )


@pages_bp.get("/track")
def track():
    spa = _serve_spa(page_title="Live Order Tracking — DRY WASH")
    if spa is not None:
        return spa
    booking_id = (request.args.get("booking_id") or "").strip().upper()
    mobile = (request.args.get("mobile") or "").strip()
    return render_template(
        "track.html",
        stages=ORDER_STAGES,
        initial_booking_id=booking_id,
        initial_mobile=mobile,
        active_page="track",
    )


@pages_bp.get("/account")
@pages_bp.get("/login")
@pages_bp.get("/register")
def account():
    if is_customer_authenticated() and request.path in ("/login", "/register"):
        return redirect(url_for("pages.customer_dashboard"))
    spa = _serve_spa(page_title="Customer Account — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    return render_template(
        "account.html",
        is_logged_in=is_customer_authenticated(),
        csrf_token=get_csrf_token(),
        active_page="account",
    )


@pages_bp.get("/dashboard")
@customer_page_required
def customer_dashboard():
    spa = _serve_spa(page_title="Customer Dashboard — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    return render_template(
        "customer_dashboard.html",
        csrf_token=get_csrf_token(),
        active_page="dashboard",
    )


@pages_bp.get("/orders")
def order_history():
    spa = _serve_spa(page_title="Order History — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    return render_template(
        "orders.html",
        is_logged_in=is_customer_authenticated(),
        active_page="orders",
    )


@pages_bp.get("/contact")
def contact():
    spa = _serve_spa(page_title="Contact Us — DRY WASH")
    if spa is not None:
        return spa
    return render_template("contact.html", active_page="contact")


@pages_bp.get("/faqs")
def faqs():
    spa = _serve_spa(page_title="FAQs — DRY WASH")
    if spa is not None:
        return spa
    return render_template("faqs.html", active_page="faqs")


@pages_bp.get("/offline")
def offline():
    spa = _serve_spa(page_title="Offline — DRY WASH")
    if spa is not None:
        return spa
    return render_template("offline.html", active_page="offline")


@pages_bp.get("/reset-password")
def reset_password():
    spa = _serve_spa(page_title="Reset Password — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    token = (request.args.get("token") or "").strip()
    return render_template("reset_password.html", token=token, active_page="account")


@pages_bp.get("/owner/register")
def owner_register():
    db = get_db()
    if super_admin_exists(db):
        spa = _serve_spa(
            status=403,
            page_title="Owner Registration Locked — DRY WASH",
            extra_text="Owner registration is locked. A SUPER_ADMIN account has already been initialized for DRY WASH.",
            cache_control="no-store",
        )
        if spa is not None:
            return spa
        return (
            render_template(
                "error.html",
                code=403,
                title="Owner Registration Locked",
                message="A SUPER_ADMIN owner account has already been initialized for DRY WASH. Please use Admin Login.",
            ),
            403,
        )
    spa = _serve_spa(
        page_title="Owner Setup (SUPER_ADMIN) — DRY WASH",
        extra_text="One-time SUPER_ADMIN initialization for DRY WASH.",
        cache_control="no-store",
    )
    if spa is not None:
        return spa
    return render_template(
        "owner_register.html",
        prefill_name=current_app.config["OWNER_NAME"],
        prefill_email=current_app.config["BUSINESS_EMAIL"],
        prefill_mobile=current_app.config["BUSINESS_PHONE"],
        prefill_business=current_app.config["BUSINESS_NAME"],
        active_page="owner_register",
    )


@pages_bp.get("/invoice/<booking_id>")
def invoice(booking_id: str):
    db = get_db()
    booking = db.query_one(
        "SELECT * FROM bookings WHERE UPPER(booking_id) = ?", (booking_id.strip().upper(),)
    )
    if not booking:
        abort(404)

    mobile_param = (request.args.get("mobile") or "").strip()
    is_owner = is_customer_authenticated() and session.get("customer_id") == booking["customer_id"]
    if not is_admin_authenticated() and not is_owner:
        if not mobile_param or not mobiles_match(booking["mobile"], mobile_param):
            return redirect(url_for("pages.track", booking_id=booking["booking_id"]))

    items = db.query_all(
        "SELECT * FROM booking_items WHERE booking_pk = ? ORDER BY id ASC", (booking["id"],)
    )
    order_row = db.query_one("SELECT * FROM orders WHERE booking_pk = ?", (booking["id"],)) or {}
    inv_row = db.query_one("SELECT * FROM invoices WHERE booking_pk = ?", (booking["id"],)) or {}
    settings = get_business_settings(db)
    upi_vpa = settings.get("upi_vpa") or current_app.config["UPI_VPA"]
    wa_num = settings.get("whatsapp_number") or current_app.config["WHATSAPP_NUMBER"]

    tracking_url = url_for(
        "pages.track", booking_id=booking["booking_id"], mobile=booking["mobile"], _external=True
    )
    wa_url = build_whatsapp_url(wa_num, format_booking_whatsapp_message(booking, tracking_url))
    upi_uri = build_upi_uri(
        upi_vpa, current_app.config["UPI_PAYEE_NAME"], float(booking["total_amount"]), booking["booking_id"]
    )
    qr_svg = generate_qr_svg(upi_uri, module_px=4)

    enriched_booking = dict(booking)
    enriched_booking["payment_status"] = order_row.get("payment_status", "Unpaid")
    enriched_booking["payment_method"] = order_row.get("payment_method", "Cash on Delivery")
    enriched_booking["payment_reference"] = order_row.get("payment_reference", "")
    enriched_booking["invoice_number"] = inv_row.get("invoice_number", booking["booking_id"])

    return render_template(
        "invoice.html",
        booking=enriched_booking,
        items=items,
        tracking_url=tracking_url,
        whatsapp_url=wa_url,
        upi_uri=upi_uri,
        upi_vpa=upi_vpa,
        qr_svg=qr_svg,
    )


@pages_bp.get("/admin/login")
def admin_login():
    if is_admin_authenticated():
        return redirect(url_for("pages.admin_dashboard"))
    spa = _serve_spa(page_title="Admin Login — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    db = get_db()
    return render_template(
        "admin_login.html",
        owner_initialized=super_admin_exists(db),
        active_page="admin",
    )


@pages_bp.get("/admin")
@admin_page_required
def admin_dashboard():
    spa = _serve_spa(page_title="Admin Operations Console — DRY WASH", cache_control="no-store")
    if spa is not None:
        return spa
    return render_template(
        "admin_dashboard.html",
        admin_name=session.get("admin_name", "Himanshu Yadav"),
        admin_email=session.get("admin_email", ""),
        admin_role=session.get("admin_role", "ADMIN"),
        csrf_token=get_csrf_token(),
        order_stages=ORDER_STAGES,
        payment_methods=PAYMENT_METHODS,
        active_page="admin",
    )


@pages_bp.get("/admin/logout")
def admin_logout_page():
    for key in ("admin_user_id", "admin_uid", "admin_name", "admin_email", "admin_role"):
        session.pop(key, None)
    return redirect(url_for("pages.admin_login"))


@pages_bp.get("/sw.js")
def service_worker():
    static_dir = Path(current_app.static_folder)
    resp = send_from_directory(str(static_dir), "sw.js", mimetype="application/javascript")
    resp.headers["Service-Worker-Allowed"] = "/"
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@pages_bp.get("/manifest.webmanifest")
def manifest_file():
    static_dir = Path(current_app.static_folder)
    return send_from_directory(
        str(static_dir), "manifest.webmanifest", mimetype="application/manifest+json"
    )


@pages_bp.get("/robots.txt")
def robots_txt():
    lines = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /owner",
        "Disallow: /api/admin",
        f"Sitemap: {url_for('pages.sitemap_xml', _external=True)}",
    ]
    return Response("\n".join(lines), mimetype="text/plain")


@pages_bp.get("/sitemap.xml")
def sitemap_xml():
    endpoints = [
        "pages.home",
        "pages.about",
        "pages.services",
        "pages.pricing",
        "pages.book",
        "pages.track",
        "pages.account",
        "pages.order_history",
        "pages.contact",
        "pages.faqs",
    ]
    urls = [url_for(ep, _external=True) for ep in endpoints]
    xml_items = "".join(f"<url><loc>{u}</loc><changefreq>weekly</changefreq></url>" for u in urls)
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        f"{xml_items}</urlset>"
    )
    return Response(xml, mimetype="application/xml")
