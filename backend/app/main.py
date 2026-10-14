import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import settings
from app.database import engine, Base, SessionLocal
from app.models.expense import ExpenseCategory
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

# Seed default categories if missing
def seed_default_categories():
    db = SessionLocal()
    try:
        defaults = [
            ("Food & Dining", "utensils", "#f97316"),
            ("Transportation", "car", "#0284c7"),
            ("Groceries", "shopping-cart", "#16a34a"),
            ("Shopping", "shopping-bag", "#9333ea"),
            ("Entertainment", "film", "#ec4899"),
            ("Utilities & Bills", "zap", "#eab308"),
            ("Travel & Stays", "plane", "#0d9488"),
            ("Health & Medical", "heart-pulse", "#ef4444"),
            ("Personal Care", "sparkles", "#8b5cf6"),
            ("Education", "book-open", "#6366f1"),
            ("Investments & Savings", "trending-up", "#10b981"),
            ("Other", "more-horizontal", "#64748b")
        ]
        existing_count = db.query(ExpenseCategory).filter(ExpenseCategory.is_default == True).count()
        if existing_count == 0:
            for name, icon, color in defaults:
                cat = ExpenseCategory(name=name, icon=icon, color=color, is_default=True)
                db.add(cat)
            db.commit()
    except Exception as e:
        print(f"Error seeding categories: {e}")
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: create tables and seed default categories
    Base.metadata.create_all(bind=engine)
    seed_default_categories()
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
