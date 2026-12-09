import re
import secrets
from datetime import datetime, timezone
from urllib.parse import quote

ORDER_STAGES = [
    "Booking Received",
    "Pickup Scheduled",
    "Clothes Received",
    "Cleaning in Progress",
    "Quality Check",
    "Ready for Delivery",
    "Delivered",
]

ALL_STATUSES = ORDER_STAGES + ["Cancelled"]
CANCELLABLE_STATUSES = {"Booking Received", "Pickup Scheduled"}

PAYMENT_METHODS = [
    "UPI",
    "QR Code",
    "Cash on Delivery",
    "Online Payment Gateway",
]

DELIVERY_FEES = {
    "Standard (48h Doorstep)": 0.0,
    "Express (24h Priority)": 99.0,
    "Same-Day Express (6h)": 199.0,
    "Hanger Valet Delivery": 69.0,
}

PICKUP_TIME_SLOTS = [
    "08:00 AM - 10:00 AM",
    "10:00 AM - 12:00 PM",
    "12:00 PM - 02:00 PM",
    "02:00 PM - 04:00 PM",
    "04:00 PM - 06:00 PM",
    "06:00 PM - 08:00 PM",
]

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def normalize_mobile(raw: str) -> str:
    return re.sub(r"[\s\-().]", "", (raw or "").strip())


def is_valid_mobile(mobile: str) -> bool:
    digits = re.sub(r"\D", "", mobile or "")
    return 10 <= len(digits) <= 15


def is_valid_email(email: str) -> bool:
    return bool(EMAIL_REGEX.match((email or "").strip()))


def mobiles_match(a: str, b: str) -> bool:
    na = re.sub(r"\D", "", a or "")
    nb = re.sub(r"\D", "", b or "")
    if not na or not nb:
        return False
    if na == nb:
        return True
    return len(na) >= 10 and len(nb) >= 10 and na[-10:] == nb[-10:]


def generate_uid(prefix: str) -> str:
    now_part = datetime.now(timezone.utc).strftime("%y%m")
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    rand_part = "".join(secrets.choice(alphabet) for _ in range(6))
    return f"{prefix}-{now_part}-{rand_part}"


def generate_booking_id() -> str:
    return generate_uid("DW")


def generate_invoice_number() -> str:
    return generate_uid("INV")


def generate_transaction_ref() -> str:
    now_part = datetime.now(timezone.utc).strftime("%y%m%d")
    return f"TXN-{now_part}-{secrets.token_hex(4).upper()}"


def validate_password_strength(password: str) -> str | None:
    if len(password or "") < 8:
        return "Password must be at least 8 characters long."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Password must include both letters and numbers."
    return None


def compute_coupon_discount(coupon: dict | None, subtotal: float) -> tuple[float, str | None]:
    if not coupon:
        return 0.0, "Coupon code not found."
    if not int(coupon.get("is_active", 0)):
        return 0.0, "This promotional coupon is no longer active."

    min_order = float(coupon.get("min_order_amount") or 0.0)
    if subtotal < min_order:
        return 0.0, f"Minimum order amount of ₹{min_order:.0f} required for {coupon['code']}."

    discount_type = coupon.get("discount_type", "percent")
    value = float(coupon.get("discount_value") or 0.0)
    max_discount = float(coupon.get("max_discount") or 0.0)

    if discount_type == "percent":
        discount = subtotal * (value / 100.0)
        if max_discount > 0:
            discount = min(discount, max_discount)
    else:
        discount = min(value, subtotal)

    return round(discount, 2), None


def build_upi_uri(vpa: str, payee_name: str, amount: float, booking_id: str) -> str:
    return (
        f"upi://pay?pa={quote(vpa)}&pn={quote(payee_name)}"
        f"&am={amount:.2f}&cu=INR&tn={quote('DRY WASH ' + booking_id)}"
    )


def build_whatsapp_url(business_number: str, message: str) -> str:
    digits = re.sub(r"\D", "", business_number or "")
    return f"https://wa.me/{digits}?text={quote(message)}"


def format_booking_whatsapp_message(booking: dict, tracking_url: str) -> str:
    return (
        f"DRY WASH — Sector 107, Noida\n"
        f"Booking ID: {booking['booking_id']}\n"
        f"Customer: {booking['customer_name']}\n"
        f"Status: {booking['status']}\n"
        f"Services: {booking['service_summary']} ({booking['total_quantity']} items)\n"
        f"Pickup: {booking['pickup_date']} | {booking['pickup_time']}\n"
        f"Total: ₹{float(booking['total_amount']):.2f}\n"
        f"Track Live: {tracking_url}"
    )
