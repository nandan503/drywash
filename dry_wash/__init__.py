from pathlib import Path
from flask import Flask, jsonify, render_template, request, send_from_directory, session
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

from .config import Config
from .db import close_db, get_business_settings, get_db, run_migrations
from .routes_api import api_bp
from .routes_pages import pages_bp
from .utils import build_whatsapp_url


def create_app(test_config: dict | None = None) -> Flask:
    """Application factory for DRY WASH."""
    root_dir = Path(__file__).resolve().parent.parent
    app = Flask(
        __name__,
        template_folder=str(root_dir / "templates"),
        static_folder=str(root_dir / "static"),
    )
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    origins = app.config.get("CORS_ORIGINS", "*")
    cors_origins = [o.strip() for o in origins.split(",")] if isinstance(origins, str) and origins != "*" else "*"
    CORS(app, resources={r"/api/*": {"origins": cors_origins}}, supports_credentials=True)

    limiter = Limiter(
        key_func=get_remote_address,
        app=app,
        enabled=bool(app.config.get("RATELIMIT_ENABLED", True)) and not bool(app.config.get("TESTING")),
        default_limits=["300 per hour"],
    )
    app.extensions["limiter"] = limiter

    app.teardown_appcontext(close_db)

    with app.app_context():
        run_migrations(app)

    app.register_blueprint(pages_bp)
    app.register_blueprint(api_bp)

    dist_dir = root_dir / "frontend" / "dist"
    app.config.setdefault("FRONTEND_DIST_DIR", str(dist_dir))

    @app.get("/assets/<path:filename>")
    def serve_frontend_assets(filename: str):
        assets_dir = Path(app.config["FRONTEND_DIST_DIR"]) / "assets"
        if not assets_dir.is_dir():
            return jsonify({"error": "Frontend assets not built."}), 404
        return send_from_directory(str(assets_dir), filename)

    @app.get("/images/<path:filename>")
    def serve_frontend_images(filename: str):
        images_dir = Path(app.config["FRONTEND_DIST_DIR"]) / "images"
        if not images_dir.is_dir():
            images_dir = root_dir / "frontend" / "public" / "images"
        if not images_dir.is_dir():
            return jsonify({"error": "Image not found."}), 404
        return send_from_directory(str(images_dir), filename)

    @app.get("/fonts/<path:filename>")
    def serve_frontend_fonts(filename: str):
        fonts_dir = Path(app.config["FRONTEND_DIST_DIR"]) / "fonts"
        if not fonts_dir.is_dir():
            fonts_dir = root_dir / "frontend" / "public" / "fonts"
        if not fonts_dir.is_dir():
            return jsonify({"error": "Font not found."}), 404
        return send_from_directory(str(fonts_dir), filename)

    # Apply tighter rate limits on sensitive auth endpoints
    limiter.limit("10 per minute")(app.view_functions["api.owner_register"])
    limiter.limit("12 per minute")(app.view_functions["api.admin_login"])
    limiter.limit("12 per minute")(app.view_functions["api.account_login"])
    limiter.limit("8 per minute")(app.view_functions["api.forgot_password"])

    @app.context_processor
    def inject_brand_context():
        settings = {}
        try:
            settings = get_business_settings(get_db())
        except Exception:
            pass
        wa_num = settings.get("whatsapp_number") or app.config["WHATSAPP_NUMBER"]
        wa_concierge = build_whatsapp_url(
            wa_num,
            "Hello DRY WASH (Sector 107, Noida), I would like assistance with a laundry pickup.",
        )
        return {
            "brand_name": settings.get("business_name") or app.config["BUSINESS_NAME"],
            "brand_tagline": app.config.get("BUSINESS_TAGLINE", "Premium Laundry & Garment Care Services"),
            "owner_name": settings.get("owner_name") or app.config["OWNER_NAME"],
            "business_phone": settings.get("business_phone") or app.config["BUSINESS_PHONE"],
            "business_email": settings.get("business_email") or app.config["BUSINESS_EMAIL"],
            "business_address": settings.get("business_address") or app.config["BUSINESS_ADDRESS"],
            "google_maps_url": settings.get("google_maps_url") or app.config["GOOGLE_MAPS_URL"],
            "whatsapp_url": settings.get("whatsapp_url") or app.config["WHATSAPP_URL"],
            "whatsapp_concierge_url": wa_concierge,
            "tax_rate_percent": float(settings.get("tax_rate_percent") or app.config["TAX_RATE_PERCENT"]),
            "customer_signed_in": bool(session.get("customer_id")),
            "customer_name_session": session.get("customer_name", ""),
        }

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(self)")
        return response

    @app.errorhandler(404)
    def handle_404(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        return render_template("error.html", code=404, title="Page Not Found", message="The requested page could not be located."), 404

    @app.errorhandler(429)
    def handle_429(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Too many requests. Please slow down and try again shortly."}), 429
        return render_template("error.html", code=429, title="Rate Limit Reached", message="Too many requests. Please wait a moment and try again."), 429

    @app.errorhandler(500)
    def handle_500(_err):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Internal server error."}), 500
        return render_template("error.html", code=500, title="Unexpected Error", message="Something went wrong on our end. Please try again."), 500

    return app
