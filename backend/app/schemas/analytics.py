from decimal import Decimal
from pydantic import BaseModel
from typing import List, Optional
from app.schemas.expense import ExpenseOut

class CategorySpend(BaseModel):
    category_id: int
    category_name: str
    icon: str
    color: str
    amount: Decimal
    percentage: float

class MonthlyTrend(BaseModel):
    month: str  # YYYY-MM
    personal_amount: Decimal
    group_amount: Decimal
    total_amount: Decimal

class DashboardSummary(BaseModel):
    total_personal_spending_this_month: Decimal
    previous_month_spending: Decimal
    month_over_month_change_pct: float
    remaining_monthly_budget: Optional[Decimal] = None
    monthly_budget_limit: Optional[Decimal] = None
    largest_category: Optional[str] = None
    total_owed_to_others: Decimal
    total_owed_by_others: Decimal
    recent_expenses: List[ExpenseOut] = []
    category_breakdown: List[CategorySpend] = []
    spending_trend: List[MonthlyTrend] = []
