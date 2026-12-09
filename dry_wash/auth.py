import hashlib
import secrets
from functools import wraps
from typing import Callable

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from flask import jsonify, redirect, request, session, url_for
from werkzeug.security import check_password_hash

_ph = PasswordHasher()

ADMIN_PANEL_ROLES = {"SUPER_ADMIN", "ADMIN", "STAFF"}


def hash_password(password: str) -> str:
    """Hash a password using Argon2id."""
    return _ph.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    """Verify a password against an Argon2id (or legacy Werkzeug) hash."""
    if not password_hash or not password:
        return False
    if password_hash.startswith("$argon2"):
        try:
            return _ph.verify(password_hash, password)
        except VerifyMismatchError:
            return False
    return check_password_hash(password_hash, password)


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def get_csrf_token() -> str:
    token = session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


def verify_csrf() -> bool:
    expected = session.get("csrf_token")
    if not expected:
        return False
    provided = request.headers.get("X-CSRF-Token") or request.form.get("csrf_token")
    if not provided and request.is_json:
        payload = request.get_json(silent=True) or {}
        provided = payload.get("csrf_token")
    if not provided:
        return False
    return secrets.compare_digest(str(expected), str(provided))


def is_admin_authenticated() -> bool:
    return bool(session.get("admin_user_id")) and session.get("admin_role") in ADMIN_PANEL_ROLES


def is_customer_authenticated() -> bool:
    return bool(session.get("customer_id")) and session.get("customer_role") == "CUSTOMER"


def admin_page_required(fn: Callable) -> Callable:
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not is_admin_authenticated():
            return redirect(url_for("pages.admin_login"))
        return fn(*args, **kwargs)

    return wrapper


def customer_page_required(fn: Callable) -> Callable:
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not is_customer_authenticated():
            return redirect(url_for("pages.account"))
        return fn(*args, **kwargs)

    return wrapper


def role_required(allowed_roles: tuple[str, ...]) -> Callable:
    """Enforce server-side role-based access control + CSRF on state mutations."""

    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if "CUSTOMER" in allowed_roles and is_customer_authenticated():
                if request.method in {"POST", "PUT", "PATCH", "DELETE"} and not verify_csrf():
                    return jsonify({"error": "Invalid or missing CSRF token."}), 403
                return fn(*args, **kwargs)

            if not is_admin_authenticated():
                return jsonify({"error": "Authentication required."}), 401

            role = session.get("admin_role")
            if role not in allowed_roles:
                return jsonify({"error": "Forbidden: insufficient role permissions."}), 403

            if request.method in {"POST", "PUT", "PATCH", "DELETE"} and not verify_csrf():
                return jsonify({"error": "Invalid or missing CSRF token."}), 403

            return fn(*args, **kwargs)

        return wrapper

    return decorator
