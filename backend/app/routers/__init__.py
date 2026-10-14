from app.routers.auth import router as auth_router
from app.routers.users import router as users_router
from app.routers.expenses import router as expenses_router
from app.routers.groups import router as groups_router
from app.routers.trips import router as trips_router
from app.routers.settlements import router as settlements_router
from app.routers.budgets import router as budgets_router
from app.routers.analytics import router as analytics_router
from app.routers.notifications import router as notifications_router
from app.routers.ai import router as ai_router

__all__ = [
    "auth_router",
    "users_router",
    "expenses_router",
    "groups_router",
    "trips_router",
    "settlements_router",
    "budgets_router",
    "analytics_router",
    "notifications_router",
    "ai_router"
]
