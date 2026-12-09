import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    """DRY WASH configuration loaded from environment variables (no hardcoded credentials)."""

    FLASK_ENV = os.getenv("FLASK_ENV", "development")
    SECRET_KEY = os.getenv("SECRET_KEY") or os.urandom(32).hex()
    PORT = int(os.getenv("PORT", "5000"))

    # Database: SQLite for local dev, PostgreSQL for production
    DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'dry_wash.db'}")

    # Official DRY WASH Business Information (authoritative defaults)
    BUSINESS_NAME = "DRY WASH"
    BUSINESS_TAGLINE = "Premium Laundry & Garment Care Services"
    OWNER_NAME = "Himanshu Yadav"
    BUSINESS_EMAIL = "nandanhimanshu89@gmail.com"
    BUSINESS_PHONE = "8447482005"
    WHATSAPP_URL = "https://wa.me/918447482005"
    WHATSAPP_NUMBER = "918447482005"
    BUSINESS_ADDRESS = "Shop No. 4, Lotus 300, Sector 107, Noida, Uttar Pradesh – 201304, India."
    GOOGLE_MAPS_URL = (
        "https://www.google.com/maps/search/?api=1&query="
        "Shop%20No.4%20Lotus%20300%20Sector%20107%20Noida%20201304"
    )
    TAX_RATE_PERCENT = float(os.getenv("TAX_RATE_PERCENT", "5.0"))

    # Payment Integration (Test/Gateway mode via env; never store raw card details)
    UPI_VPA = os.getenv("UPI_VPA", "8447482005@upi")
    UPI_PAYEE_NAME = os.getenv("UPI_PAYEE_NAME", "DRY WASH")
    PAYMENT_GATEWAY_PROVIDER = os.getenv("PAYMENT_GATEWAY_PROVIDER", "razorpay_test")
    PAYMENT_GATEWAY_KEY_ID = os.getenv("PAYMENT_GATEWAY_KEY_ID", "")
    PAYMENT_GATEWAY_KEY_SECRET = os.getenv("PAYMENT_GATEWAY_KEY_SECRET", "")

    # Optional Notification Providers (only active when credentials are provided)
    SMTP_HOST = os.getenv("SMTP_HOST", "")
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM = os.getenv("SMTP_FROM", BUSINESS_EMAIL)
    WHATSAPP_API_TOKEN = os.getenv("WHATSAPP_API_TOKEN", "")
    WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "")

    # Rate limiting & CORS
    RATELIMIT_ENABLED = os.getenv("RATELIMIT_ENABLED", "true").lower() == "true"
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "*")

    # Session & Cookie Security
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"
    PERMANENT_SESSION_LIFETIME = 60 * 60 * 12  # 12 hours
