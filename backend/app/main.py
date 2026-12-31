import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text
from app.config import IS_VERCEL, settings
from app.database import engine, Base, SessionLocal
from app.models.expense import ExpenseCategory, Expense, ExpenseSplit
from app.models.user import User
from app.models.group import Group, GroupMember
from app.models.settlement import Settlement
from app.models.budget import Budget
from app.models.notification import Notification
from app.services.auth import get_password_hash
from app.routers import (
    auth_router,
    users_router,
    expenses_router,
    groups_router,
    trips_router,
    settlements_router,
    budgets_router,
    analytics_router,
    notifications_router,
    ai_router
)

def ensure_schema_columns():
    """Safely migrates new columns/nullability on existing tables if missing."""
    try:
        inspector = inspect(engine)
        if inspector.has_table("groups"):
            cols = {col["name"] for col in inspector.get_columns("groups")}
            with engine.begin() as conn:
                if "group_type" not in cols:
                    conn.execute(text("ALTER TABLE groups ADD COLUMN group_type VARCHAR(30) DEFAULT 'ROOM'"))
                if "target_members" not in cols:
                    conn.execute(text("ALTER TABLE groups ADD COLUMN target_members INTEGER DEFAULT 3"))

        if inspector.has_table("expense_categories"):
            cat_cols = {col["name"] for col in inspector.get_columns("expense_categories")}
            if "group_id" not in cat_cols:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE expense_categories ADD COLUMN group_id INTEGER"))

        if inspector.has_table("users") and engine.dialect.name == "postgresql":
            user_cols = {col["name"]: col for col in inspector.get_columns("users")}
            email_col = user_cols.get("email")
            if email_col and not email_col.get("nullable", True):
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE users ALTER COLUMN email DROP NOT NULL"))
    except Exception as e:
        print(f"Schema migration check note: {e}")

# Consolidate duplicate 'Travel & Commute' into single 'Transportation' default category
def consolidate_travel_categories():
    db = SessionLocal()
    try:
        travel = db.query(ExpenseCategory).filter(
            ExpenseCategory.is_default == True,
            text("LOWER(name) = 'travel & commute'")
        ).first()
        trans = db.query(ExpenseCategory).filter(
            ExpenseCategory.is_default == True,
            text("LOWER(name) = 'transportation'")
        ).first()
        if travel and trans:
            db.query(Expense).filter(Expense.category_id == travel.id).update(
                {Expense.category_id: trans.id}, synchronize_session=False
            )
            travel_budgets = db.query(Budget).filter(Budget.category_id == travel.id).all()
            for tb in travel_budgets:
                conflict = db.query(Budget).filter(
                    Budget.user_id == tb.user_id,
                    Budget.month_year == tb.month_year,
                    Budget.category_id == trans.id
                ).first()
                if conflict:
                    db.delete(tb)
                else:
                    tb.category_id = trans.id
            db.flush()
            db.delete(travel)
            db.commit()
        elif travel and not trans:
            travel.name = "Transportation"
            db.commit()
    except Exception as e:
        db.rollback()
        print(f"Travel category merge note: {e}")
    finally:
        db.close()

# Seed default categories if missing
def seed_default_categories():
    db = SessionLocal()
    try:
        defaults = [
            ("Food & Dining", "utensils", "#f97316"),
            ("Groceries", "shopping-cart", "#16a34a"),
            ("Rent & Housing", "home", "#6366f1"),
            ("Transportation", "car", "#0284c7"),
            ("Utilities & Bills", "zap", "#eab308"),
            ("Gas & Fuel", "fuel", "#ef4444"),
            ("Entertainment", "film", "#ec4899"),
            ("Shopping", "shopping-bag", "#9333ea"),
            ("Travel & Stays", "plane", "#0d9488"),
            ("Health & Medical", "heart-pulse", "#ef4444"),
            ("Personal Care", "sparkles", "#8b5cf6"),
            ("Education", "book-open", "#6366f1"),
            ("Investments & Savings", "trending-up", "#10b981"),
            ("Other", "more-horizontal", "#64748b")
        ]
        existing_names = {
            c.name.lower()
            for c in db.query(ExpenseCategory).filter(ExpenseCategory.is_default == True).all()
        }
        added = False
        for name, icon, color in defaults:
            if name.lower() not in existing_names:
                cat = ExpenseCategory(name=name, icon=icon, color=color, is_default=True)
                db.add(cat)
                added = True
        if added:
            db.commit()
    except Exception as e:
        print(f"Error seeding categories: {e}")
    finally:
        db.close()


def seed_demo_data():
    """Creates idempotent dummy demo accounts with realistic sample data so new users can explore PennyPath."""
    db = SessionLocal()
    try:
        demo_specs = [
            ("demo_alex", "alex.demo@pennypath.app", "Alex Rivera"),
            ("demo_priya", "priya.demo@pennypath.app", "Priya Sharma"),
            ("demo_rohan", "rohan.demo@pennypath.app", "Rohan Verma"),
        ]
        demo_hash = None
        users = {}
        for uname, email, full_name in demo_specs:
            user = db.query(User).filter(User.username == uname).first()
            if not user:
                if demo_hash is None:
                    demo_hash = get_password_hash("Demo@1234")
                user = User(
                    email=email,
                    username=uname,
                    full_name=full_name,
                    hashed_password=demo_hash,
                    currency_code="INR",
                    is_active=True,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
            users[uname] = user

        alex = users["demo_alex"]
        priya = users["demo_priya"]
        rohan = users["demo_rohan"]

        # Only populate sample expenses/groups if Alex has no expenses yet
        existing_count = db.query(Expense).filter(Expense.creator_id == alex.id).count()
        if existing_count > 0:
            return

        cats = {c.name.lower(): c.id for c in db.query(ExpenseCategory).all()}
        default_cat_id = next(iter(cats.values()), None)
        if not default_cat_id:
            return

        def cat_id(name: str) -> int:
            return cats.get(name.lower(), default_cat_id)

        now = datetime.now(timezone.utc)
        month_str = now.strftime("%Y-%m")
        day_start = now.replace(hour=9, minute=30, second=0, microsecond=0)

        def days_ago(n: int, hour: int = 10) -> datetime:
            target = (day_start - timedelta(days=n)).replace(hour=hour, minute=15)
            if n <= 6 and target.month != now.month:
                return now.replace(day=1, hour=hour, minute=15)
            return target

        # 1. Personal Expenses for Alex
        personal_items = [
            ("Morning Coffee & Croissant", "280.00", "Food & Dining", days_ago(0, 9), "Blue Tokai"),
            ("Metro Commute Pass", "650.00", "Transportation", days_ago(1, 10), "Metro Rail"),
            ("Weekly Fresh Groceries", "1450.00", "Groceries", days_ago(2, 18), "Nature's Basket"),
            ("Fiber Broadband Bill", "999.00", "Utilities & Bills", days_ago(3, 11), "ACT Fibernet"),
            ("Weekend Movie Tickets", "520.00", "Entertainment", days_ago(4, 19), "PVR Cinemas"),
            ("Pharmacy & Vitamins", "340.00", "Health & Medical", days_ago(5, 16), "Apollo Pharmacy"),
            ("Last Month Dining Out", "1850.00", "Food & Dining", day_start - timedelta(days=33), "Toit Brewpub"),
            ("Last Month Groceries", "2100.00", "Groceries", day_start - timedelta(days=38), "BigBasket"),
        ]
        for title, amt, cname, dt, merchant in personal_items:
            db.add(Expense(
                title=title,
                amount=Decimal(amt),
                currency="INR",
                date=dt,
                category_id=cat_id(cname),
                payer_id=alex.id,
                creator_id=alex.id,
                group_id=None,
                split_method="EQUAL",
                merchant=merchant,
                notes="Sample personal expense",
            ))

        # 2. Shared Room Workspace with Alex, Priya, Rohan
        grp = db.query(Group).filter(Group.invite_code == "DEMO4B").first()
        if not grp:
            grp = Group(
                name="Apartment 4B Roommates",
                description="Monthly rent, utilities, and shared household bills",
                group_type="ROOM",
                target_members=3,
                created_by_id=alex.id,
                invite_code="DEMO4B",
            )
            db.add(grp)
            db.commit()
            db.refresh(grp)
            db.add_all([
                GroupMember(group_id=grp.id, user_id=alex.id, role="admin"),
                GroupMember(group_id=grp.id, user_id=priya.id, role="member"),
                GroupMember(group_id=grp.id, user_id=rohan.id, role="member"),
            ])
            db.commit()

        shared_bills = [
            ("Monthly Apartment Rent", "18000.00", "Rent & Housing", alex.id, days_ago(1, 10), "Landlord Transfer"),
            ("Electricity & Wi-Fi Bill", "2400.00", "Utilities & Bills", priya.id, days_ago(2, 14), "BESCOM & JioFiber"),
            ("Shared Kitchen Groceries", "1800.00", "Groceries", rohan.id, days_ago(0, 12), "DMart"),
        ]
        for title, total_amt, cname, payer_id, dt, merchant in shared_bills:
            total_dec = Decimal(total_amt)
            share_dec = (total_dec / Decimal(3)).quantize(Decimal("0.01"))
            ge = Expense(
                title=title,
                amount=total_dec,
                currency="INR",
                date=dt,
                category_id=cat_id(cname),
                payer_id=payer_id,
                creator_id=payer_id,
                group_id=grp.id,
                split_method="EQUAL",
                merchant=merchant,
                notes="Shared 3-way split in Apartment 4B Roommates",
            )
            db.add(ge)
            db.commit()
            db.refresh(ge)
            db.add_all([
                ExpenseSplit(expense_id=ge.id, user_id=alex.id, allocated_amount=share_dec),
                ExpenseSplit(expense_id=ge.id, user_id=priya.id, allocated_amount=share_dec),
                ExpenseSplit(expense_id=ge.id, user_id=rohan.id, allocated_amount=share_dec),
            ])

        # 3. Sample Confirmed Settlement
        db.add(Settlement(
            group_id=grp.id,
            payer_id=rohan.id,
            payee_id=alex.id,
            amount=Decimal("2000.00"),
            currency="INR",
            status="COMPLETED",
            payment_method="UPI",
            proof_note="Partial rent transfer via GPay",
            settled_at=days_ago(0, 14),
        ))

        # 4. Sample Monthly Budgets for Alex
        db.add_all([
            Budget(user_id=alex.id, category_id=None, month_year=month_str, amount_limit=Decimal("30000.00"), alert_threshold=80),
            Budget(user_id=alex.id, category_id=cat_id("Food & Dining"), month_year=month_str, amount_limit=Decimal("5000.00"), alert_threshold=80),
            Budget(user_id=alex.id, category_id=cat_id("Groceries"), month_year=month_str, amount_limit=Decimal("4000.00"), alert_threshold=80),
        ])

        # 5. Welcome Notifications
        db.add_all([
            Notification(
                user_id=alex.id,
                title="Welcome to PennyPath Demo",
                message="Explore Dashboard insights, My Expenses Calendar, Sharing splits, and Reports.",
                type="INFO",
                is_read=False,
                link="/dashboard",
            ),
            Notification(
                user_id=alex.id,
                title="Shared Bill Added",
                message="Priya Sharma added Electricity & Wi-Fi Bill (₹2,400.00) in Apartment 4B Roommates.",
                type="EXPENSE",
                is_read=False,
                link=f"/groups/{grp.id}",
            ),
        ])

        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error seeding demo data: {e}")
    finally:
        db.close()


_db_initialized = False


def ensure_db_initialized():
    global _db_initialized
    if _db_initialized:
        return
    if settings.DATABASE_URL.startswith("postgresql"):
        try:
            with engine.connect() as conn:
                row = conn.execute(text("""
                    SELECT
                        (SELECT is_nullable FROM information_schema.columns
                         WHERE table_schema = current_schema()
                           AND table_name = 'users'
                           AND column_name = 'email'
                         LIMIT 1) AS email_nullable,
                        EXISTS(
                            SELECT 1 FROM information_schema.columns
                            WHERE table_schema = current_schema()
                              AND table_name = 'expense_categories'
                              AND column_name = 'group_id'
                        ) AS has_cat_group,
                        NOT EXISTS(
                            SELECT 1 FROM expense_categories
                            WHERE is_default = TRUE AND LOWER(name) = 'travel & commute'
                        ) AS travel_merged,
                        EXISTS(SELECT 1 FROM users WHERE username = 'demo_alex') AS has_demo
                """)).first()
                if row and row.email_nullable == "YES" and row.has_cat_group and row.travel_merged and row.has_demo:
                    _db_initialized = True
                    return
        except Exception:
            pass
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    consolidate_travel_categories()
    seed_default_categories()
    seed_demo_data()
    _db_initialized = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: create tables, ensure columns, and seed default categories + demo data
    ensure_db_initialized()
    yield
    # Shutdown

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Smart Personal & Group Expense Management API with Automated Splits and Debt Settlements",
    version="1.0.0",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def vercel_cold_start_init(request: Request, call_next):
    if IS_VERCEL and not _db_initialized:
        ensure_db_initialized()
    return await call_next(request)

# Mount static uploads
uploads_dir = os.path.abspath(settings.UPLOAD_DIR)
os.makedirs(uploads_dir, exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory=uploads_dir), name="uploads")

# Include Routers
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(users_router, prefix=settings.API_V1_STR)
app.include_router(expenses_router, prefix=settings.API_V1_STR)
app.include_router(groups_router, prefix=settings.API_V1_STR)
app.include_router(trips_router, prefix=settings.API_V1_STR)
app.include_router(settlements_router, prefix=settings.API_V1_STR)
app.include_router(budgets_router, prefix=settings.API_V1_STR)
app.include_router(analytics_router, prefix=settings.API_V1_STR)
app.include_router(notifications_router, prefix=settings.API_V1_STR)
app.include_router(ai_router, prefix=settings.API_V1_STR)

@app.get("/")
def root():
    return {
        "app": settings.PROJECT_NAME,
        "version": "1.0.0",
        "status": "online",
        "docs": "/docs"
    }

@app.get("/api/health")
def health_check():
    return {"status": "healthy", "database": "connected"}
