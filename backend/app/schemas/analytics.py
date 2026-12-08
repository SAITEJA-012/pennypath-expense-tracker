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
    count: int = 1

class MonthlyTrend(BaseModel):
    month: str  # YYYY-MM or YYYY-MM-DD
    personal_amount: Decimal
    group_amount: Decimal
    total_amount: Decimal

class ReportMemberSpend(BaseModel):
    user_id: int
    full_name: str
    username: str
    total_paid: Decimal
    fair_share: Decimal
    net_balance: Decimal

class ReportTransactionItem(BaseModel):
    id: int
    title: str
    date: str
    category_name: str
    category_color: str
    scope: str
    group_name: Optional[str] = None
    payer_name: str
    total_bill_amount: Decimal
    effective_amount: Decimal
    split_method: str

class ReportsResponse(BaseModel):
    report_scope: str  # INDIVIDUAL or GROUP
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    total_spend: Decimal
    personal_spend: Decimal
    shared_split_spend: Decimal
    transaction_count: int
    largest_category: Optional[str] = None
    category_breakdown: List[CategorySpend] = []
    trend: List[MonthlyTrend] = []
    member_breakdown: List[ReportMemberSpend] = []
    transactions: List[ReportTransactionItem] = []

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
