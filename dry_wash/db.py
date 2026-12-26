import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from flask import current_app, g

try:
    import psycopg2
    import psycopg2.extras
except ImportError:  # pragma: no cover
    psycopg2 = None


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class DBConnection:
    """Cross-dialect database adapter supporting SQLite (dev) and PostgreSQL (prod)."""

    def __init__(self, conn: Any, dialect: str):
        self.conn = conn
        self.dialect = dialect

    def _adapt_sql(self, sql: str) -> str:
        if self.dialect == "postgresql":
            return sql.replace("?", "%s")
        return sql

    def execute(self, sql: str, params: tuple = ()) -> Any:
        adapted = self._adapt_sql(sql)
        if self.dialect == "postgresql":
            cur = self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
            cur.execute(adapted, params)
            return cur
        cur = self.conn.cursor()
        cur.execute(adapted, params)
        return cur

    def insert(self, sql: str, params: tuple = ()) -> int:
        if self.dialect == "postgresql":
            adapted = self._adapt_sql(sql).rstrip().rstrip(";") + " RETURNING id"
            cur = self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
            cur.execute(adapted, params)
            row = cur.fetchone()
            return int(row["id"])
        cur = self.conn.cursor()
        cur.execute(sql, params)
        return int(cur.lastrowid)

    def query_one(self, sql: str, params: tuple = ()) -> Optional[dict]:
        cur = self.execute(sql, params)
        row = cur.fetchone()
        return dict(row) if row is not None else None

    def query_all(self, sql: str, params: tuple = ()) -> list[dict]:
        cur = self.execute(sql, params)
        return [dict(r) for r in cur.fetchall()]

    def commit(self) -> None:
        self.conn.commit()

    def rollback(self) -> None:
        self.conn.rollback()

    def close(self) -> None:
        self.conn.close()


def _resolve_sqlite_path(database_url: str) -> str:
    if database_url == "sqlite:///:memory:":
        return ":memory:"
    if database_url.startswith("sqlite:///"):
        raw_path = database_url[len("sqlite:///"):]
        path = Path(raw_path)
        if not path.is_absolute():
            path = Path(current_app.root_path).parent / path
        path.parent.mkdir(parents=True, exist_ok=True)
        return str(path)
    return database_url


def open_connection(database_url: str) -> DBConnection:
    if database_url.startswith("postgres://") or database_url.startswith("postgresql://"):
        if psycopg2 is None:
            raise RuntimeError("psycopg2-binary is required for PostgreSQL connections.")
        conn = psycopg2.connect(database_url)
        return DBConnection(conn, "postgresql")

    db_path = _resolve_sqlite_path(database_url)
    conn = sqlite3.connect(db_path, detect_types=sqlite3.PARSE_DECLTYPES)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return DBConnection(conn, "sqlite")


def get_db() -> DBConnection:
    if "db" not in g:
        g.db = open_connection(current_app.config["DATABASE_URL"])
    return g.db


def close_db(_exc: Optional[BaseException] = None) -> None:
    db = g.pop("db", None)
    if db is not None:
        db.close()


DEFAULT_SERVICES = [
    {
        "slug": "wash-and-fold",
        "name": "Wash & Fold",
        "category": "Everyday Essentials",
        "tagline": "RO-softened wash, gentle detergents & crisp folding.",
        "description": "Everyday garments sorted by color and fabric, washed in single-customer isolated batches, and neatly folded.",
        "price": 119.0,
        "unit": "per kg",
        "turnaround": "48 Hours",
        "image_url": "/images/service-wash-fold.jpg",
        "badge": "Most Popular",
        "sort_order": 1,
    },
    {
        "slug": "dry-cleaning",
        "name": "Dry Cleaning",
        "category": "Tailored & Formal",
        "tagline": "Perc-free hydrocarbon cleaning & contour finishing for suits and silks.",
        "description": "Precision stain pre-treatment, eco-solvent cleansing, and tailored steam pressing for formal wear, sarees, and blazers.",
        "price": 239.0,
        "unit": "per piece",
        "turnaround": "48 Hours",
        "image_url": "/images/service-dry-clean.jpg",
        "badge": "Signature Care",
        "sort_order": 2,
    },
    {
        "slug": "steam-ironing",
        "name": "Steam Ironing",
        "category": "Crisp Finishing",
        "tagline": "Vacuum-table pure steam press with zero fabric shine.",
        "description": "Calibrated steam finishing that removes creases cleanly from shirts, trousers, and ethnic wear.",
        "price": 45.0,
        "unit": "per piece",
        "turnaround": "24 Hours",
        "image_url": "/images/service-steam-iron.jpg",
        "badge": "",
        "sort_order": 3,
    },
    {
        "slug": "premium-garment-care",
        "name": "Premium Garment Care",
        "category": "Couture & Heritage",
        "tagline": "White-glove specialist care for cashmere, bridal & designer wear.",
        "description": "Dedicated textile assessment, pH-neutral hand treatment, micro-spotting, and breathable archival packaging.",
        "price": 549.0,
        "unit": "per piece",
        "turnaround": "72 Hours",
        "image_url": "/images/hero-atelier.jpg",
        "badge": "Couture Care",
        "sort_order": 4,
    },
    {
        "slug": "shoe-cleaning",
        "name": "Shoe Cleaning",
        "category": "Footwear Restoration",
        "tagline": "Sole-to-upper restoration for sneakers, leather shoes & suede.",
        "description": "Deep foam wash, suede nap brushing, leather conditioning, odor sanitization, and protective finish.",
        "price": 379.0,
        "unit": "per pair",
        "turnaround": "48 Hours",
        "image_url": "/images/service-shoe-care.jpg",
        "badge": "Specialist",
        "sort_order": 5,
    },
    {
        "slug": "blanket-cleaning",
        "name": "Blanket Cleaning",
        "category": "Bedding & Quilts",
        "tagline": "Deep allergen extraction & sanitization for duvets, quilts & blankets.",
        "description": "Large-drum sanitized wash and humidity-controlled drying for winter blankets, quilts, and comforters.",
        "price": 399.0,
        "unit": "per piece",
        "turnaround": "72 Hours",
        "image_url": "/images/service-blanket-care.jpg",
        "badge": "Allergen Free",
        "sort_order": 6,
    },
    {
        "slug": "curtain-cleaning",
        "name": "Curtain Cleaning",
        "category": "Drapery & Interiors",
        "tagline": "Pleat-safe dust removal & deodorizing for curtains and drapes.",
        "description": "Specialized drapery cleaning preserving fabric lining, pleats, and color vibrancy without shrinkage.",
        "price": 299.0,
        "unit": "per panel",
        "turnaround": "72 Hours",
        "image_url": "/images/service-curtain-care.jpg",
        "badge": "Home Care",
        "sort_order": 7,
    },
    {
        "slug": "express-laundry",
        "name": "Express Laundry",
        "category": "Priority Same-Day",
        "tagline": "Dedicated 6-hour express wash, steam press & doorstep return.",
        "description": "Fast-tracked single-batch laundry and crisp finishing built for urgent wardrobe needs.",
        "price": 219.0,
        "unit": "per kg",
        "turnaround": "6 Hours",
        "image_url": "/images/about-atelier.jpg",
        "badge": "6-Hour Express",
        "sort_order": 8,
    },
]

DEFAULT_COUPONS = [
    {
        "code": "DRYWASH15",
        "title": "15% Welcome Care Privilege",
        "description": "Save 15% on orders above ₹450 across any service.",
        "discount_type": "percent",
        "discount_value": 15.0,
        "min_order_amount": 450.0,
        "max_discount": 400.0,
    },
    {
        "code": "AQUA20",
        "title": "20% Couture & Dry Clean Offer",
        "description": "20% off dry cleaning and premium garment care orders above ₹750.",
        "discount_type": "percent",
        "discount_value": 20.0,
        "min_order_amount": 750.0,
        "max_discount": 500.0,
    },
]


def _migration_001_schema(db: DBConnection) -> None:
    pk = "SERIAL PRIMARY KEY" if db.dialect == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    ddl = [
        f"""
        CREATE TABLE IF NOT EXISTS users (
            id {pk},
            unique_uid TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            mobile TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF', 'CUSTOMER')),
            is_active INTEGER NOT NULL DEFAULT 1,
            email_verified INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS owner_accounts (
            id {pk},
            user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
            owner_id TEXT NOT NULL UNIQUE,
            business_name TEXT NOT NULL,
            singleton_slot INTEGER NOT NULL UNIQUE DEFAULT 1 CHECK (singleton_slot = 1),
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS customers (
            id {pk},
            user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
            customer_uid TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            mobile TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL,
            default_address TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS customer_addresses (
            id {pk},
            customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            label TEXT NOT NULL DEFAULT 'Home',
            address_line TEXT NOT NULL,
            latitude REAL,
            longitude REAL,
            is_default INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS staff_profiles (
            id {pk},
            user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
            staff_uid TEXT NOT NULL UNIQUE,
            department TEXT NOT NULL DEFAULT 'Pickup & Delivery',
            permissions_json TEXT NOT NULL DEFAULT '[]',
            is_available INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS services (
            id {pk},
            slug TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            tagline TEXT NOT NULL,
            description TEXT NOT NULL,
            unit TEXT NOT NULL,
            turnaround TEXT NOT NULL,
            image_url TEXT NOT NULL,
            badge TEXT NOT NULL DEFAULT '',
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS pricing (
            id {pk},
            service_id INTEGER NOT NULL UNIQUE REFERENCES services(id) ON DELETE CASCADE,
            base_price REAL NOT NULL CHECK (base_price > 0),
            express_multiplier REAL NOT NULL DEFAULT 1.5,
            currency TEXT NOT NULL DEFAULT 'INR',
            updated_by TEXT NOT NULL DEFAULT 'System',
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS coupons (
            id {pk},
            code TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            discount_type TEXT NOT NULL,
            discount_value REAL NOT NULL,
            min_order_amount REAL NOT NULL DEFAULT 0,
            max_discount REAL NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS bookings (
            id {pk},
            booking_id TEXT NOT NULL UNIQUE,
            customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            customer_name TEXT NOT NULL,
            mobile TEXT NOT NULL,
            email TEXT NOT NULL,
            pickup_address TEXT NOT NULL,
            delivery_address TEXT NOT NULL,
            pickup_lat REAL,
            pickup_lng REAL,
            delivery_lat REAL,
            delivery_lng REAL,
            service_summary TEXT NOT NULL,
            total_quantity INTEGER NOT NULL,
            pickup_date TEXT NOT NULL,
            pickup_time TEXT NOT NULL,
            delivery_preference TEXT NOT NULL,
            special_instructions TEXT NOT NULL DEFAULT '',
            coupon_code TEXT NOT NULL DEFAULT '',
            subtotal REAL NOT NULL,
            delivery_fee REAL NOT NULL DEFAULT 0,
            discount_amount REAL NOT NULL DEFAULT 0,
            tax_amount REAL NOT NULL DEFAULT 0,
            total_amount REAL NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS booking_items (
            id {pk},
            booking_pk INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
            service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
            service_name TEXT NOT NULL,
            unit TEXT NOT NULL,
            unit_price REAL NOT NULL,
            quantity INTEGER NOT NULL,
            line_total REAL NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS orders (
            id {pk},
            order_uid TEXT NOT NULL UNIQUE,
            booking_pk INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
            booking_id TEXT NOT NULL UNIQUE,
            customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            current_stage TEXT NOT NULL,
            payment_status TEXT NOT NULL DEFAULT 'Unpaid',
            payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
            payment_reference TEXT NOT NULL DEFAULT '',
            admin_notes TEXT NOT NULL DEFAULT '',
            cancellation_reason TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS order_status_history (
            id {pk},
            booking_pk INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
            status TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            updated_by TEXT NOT NULL DEFAULT 'System',
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS pickup_delivery_assignments (
            id {pk},
            booking_pk INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
            pickup_staff_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            delivery_staff_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            staff_name TEXT NOT NULL DEFAULT '',
            pickup_slot_confirmed TEXT NOT NULL DEFAULT '',
            delivery_slot_confirmed TEXT NOT NULL DEFAULT '',
            assigned_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS payments (
            id {pk},
            booking_pk INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
            booking_id TEXT NOT NULL,
            transaction_ref TEXT NOT NULL UNIQUE,
            payment_method TEXT NOT NULL,
            gateway TEXT NOT NULL DEFAULT 'razorpay_test',
            gateway_order_id TEXT NOT NULL DEFAULT '',
            amount REAL NOT NULL,
            status TEXT NOT NULL,
            paid_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS invoices (
            id {pk},
            invoice_number TEXT NOT NULL UNIQUE,
            booking_pk INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
            booking_id TEXT NOT NULL UNIQUE,
            customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            subtotal REAL NOT NULL,
            delivery_fee REAL NOT NULL,
            discount_amount REAL NOT NULL,
            tax_amount REAL NOT NULL,
            total_amount REAL NOT NULL,
            payment_status TEXT NOT NULL,
            issued_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS notifications (
            id {pk},
            customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
            user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            booking_id TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            channel TEXT NOT NULL DEFAULT 'in_app',
            provider_status TEXT NOT NULL DEFAULT 'delivered_in_app',
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS business_settings (
            id {pk},
            setting_key TEXT NOT NULL UNIQUE,
            setting_value TEXT NOT NULL,
            updated_by TEXT NOT NULL DEFAULT 'System',
            updated_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS password_resets (
            id {pk},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        """,
        f"""
        CREATE TABLE IF NOT EXISTS contact_messages (
            id {pk},
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            mobile TEXT NOT NULL DEFAULT '',
            subject TEXT NOT NULL,
            message TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'New',
            created_at TEXT NOT NULL
        );
        """,
        "CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);",
        "CREATE INDEX IF NOT EXISTS idx_bookings_id ON bookings(booking_id);",
        "CREATE INDEX IF NOT EXISTS idx_bookings_mobile ON bookings(mobile);",
        "CREATE INDEX IF NOT EXISTS idx_orders_stage ON orders(current_stage);",
        "CREATE INDEX IF NOT EXISTS idx_notifications_cust ON notifications(customer_id);",
    ]
    for stmt in ddl:
        db.execute(stmt)


def _migration_002_seed_catalog(db: DBConnection, app) -> None:
    """Seed services, pricing, coupons, and official business settings (NEVER seeds fake bookings or owner accounts)."""
    now = utc_now_iso()

    if not db.query_one("SELECT id FROM services LIMIT 1"):
        for svc in DEFAULT_SERVICES:
            service_id = db.insert(
                """
                INSERT INTO services (
                    slug, name, category, tagline, description, unit, turnaround,
                    image_url, badge, is_active, sort_order, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (
                    svc["slug"],
                    svc["name"],
                    svc["category"],
                    svc["tagline"],
                    svc["description"],
                    svc["unit"],
                    svc["turnaround"],
                    svc["image_url"],
                    svc["badge"],
                    svc["sort_order"],
                    now,
                    now,
                ),
            )
            db.execute(
                """
                INSERT INTO pricing (service_id, base_price, express_multiplier, currency, updated_by, updated_at)
                VALUES (?, ?, 1.5, 'INR', 'System', ?)
                """,
                (service_id, svc["price"], now),
            )

    if not db.query_one("SELECT id FROM coupons LIMIT 1"):
        for cpn in DEFAULT_COUPONS:
            db.execute(
                """
                INSERT INTO coupons (
                    code, title, description, discount_type, discount_value,
                    min_order_amount, max_discount, is_active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    cpn["code"],
                    cpn["title"],
                    cpn["description"],
                    cpn["discount_type"],
                    cpn["discount_value"],
                    cpn["min_order_amount"],
                    cpn["max_discount"],
                    now,
                ),
            )

    official_settings = {
        "business_name": app.config["BUSINESS_NAME"],
        "owner_name": app.config["OWNER_NAME"],
        "business_email": app.config["BUSINESS_EMAIL"],
        "business_phone": app.config["BUSINESS_PHONE"],
        "whatsapp_url": app.config["WHATSAPP_URL"],
        "whatsapp_number": app.config["WHATSAPP_NUMBER"],
        "business_address": app.config["BUSINESS_ADDRESS"],
        "google_maps_url": app.config["GOOGLE_MAPS_URL"],
        "tax_rate_percent": str(app.config["TAX_RATE_PERCENT"]),
        "upi_vpa": app.config["UPI_VPA"],
        "operating_hours": "Mon–Sun: 7:30 AM – 9:30 PM",
    }
    for key, val in official_settings.items():
        if not db.query_one("SELECT id FROM business_settings WHERE setting_key = ?", (key,)):
            db.execute(
                """
                INSERT INTO business_settings (setting_key, setting_value, updated_by, updated_at)
                VALUES (?, ?, 'System', ?)
                """,
                (key, val, now),
            )


def _migration_003_update_service_images(db: DBConnection) -> None:
    """Update legacy /static/images/*.svg catalog paths to the photography in /images/*.jpg."""
    now = utc_now_iso()
    for svc in DEFAULT_SERVICES:
        db.execute(
            """
            UPDATE services
            SET image_url = ?, updated_at = ?
            WHERE slug = ? AND image_url LIKE '/static/images/%'
            """,
            (svc["image_url"], now, svc["slug"]),
        )


def run_migrations(app) -> None:
    """Apply versioned idempotent database migrations."""
    db = open_connection(app.config["DATABASE_URL"])
    pk = "SERIAL PRIMARY KEY" if db.dialect == "postgresql" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    try:
        db.execute(
            f"""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id {pk},
                version TEXT NOT NULL UNIQUE,
                applied_at TEXT NOT NULL
            );
            """
        )

        migrations = [
            ("001_initial_schema", lambda conn: _migration_001_schema(conn)),
            ("002_seed_catalog_and_settings", lambda conn: _migration_002_seed_catalog(conn, app)),
            ("003_update_service_images", lambda conn: _migration_003_update_service_images(conn)),
        ]
        for version, fn in migrations:
            already = db.query_one("SELECT id FROM schema_migrations WHERE version = ?", (version,))
            if not already:
                fn(db)
                db.execute(
                    "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                    (version, utc_now_iso()),
                )
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def super_admin_exists(db: DBConnection) -> bool:
    """Server-side check whether a SUPER_ADMIN owner account has already been initialized."""
    row = db.query_one("SELECT id FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1")
    if row:
        return True
    owner = db.query_one("SELECT id FROM owner_accounts LIMIT 1")
    return bool(owner)


def get_business_settings(db: DBConnection) -> dict[str, str]:
    rows = db.query_all("SELECT setting_key, setting_value FROM business_settings")
    return {r["setting_key"]: r["setting_value"] for r in rows}
