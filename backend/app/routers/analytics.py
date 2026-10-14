from datetime import datetime, timezone, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, or_
from app.database import get_db
from app.models.user import User
from app.models.expense import Expense, ExpenseCategory, ExpenseSplit
from app.models.budget import Budget
from app.models.settlement import Settlement
from app.models.group import GroupMember
from app.schemas.analytics import DashboardSummary, CategorySpend, MonthlyTrend
from app.schemas.expense import ExpenseOut
from app.services.auth import get_current_user

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    current_month_str = now.strftime("%Y-%m")
    current_month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)

    # Previous month range
    if now.month == 1:
        prev_month_start = datetime(now.year - 1, 12, 1, tzinfo=timezone.utc)
        prev_month_end = datetime(now.year, 1, 1, tzinfo=timezone.utc)
    else:
        prev_month_start = datetime(now.year, now.month - 1, 1, tzinfo=timezone.utc)
        prev_month_end = current_month_start

    # 1. Total personal spending this month
    this_month_spent = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == current_user.id,
        Expense.group_id.is_(None),
        Expense.trip_id.is_(None),
        Expense.date >= current_month_start
    ).scalar() or Decimal("0.00")
    this_month_spent = Decimal(str(this_month_spent))

    # 2. Previous month personal spending
    prev_month_spent = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == current_user.id,
        Expense.group_id.is_(None),
        Expense.trip_id.is_(None),
        Expense.date >= prev_month_start,
        Expense.date < prev_month_end
    ).scalar() or Decimal("0.00")
    prev_month_spent = Decimal(str(prev_month_spent))

    # Month over month %
    if prev_month_spent > Decimal("0.00"):
        change_pct = float((this_month_spent - prev_month_spent) / prev_month_spent * 100)
    else:
        change_pct = 0.0

    # 3. Overall monthly budget
    overall_budget = db.query(Budget).filter(
        Budget.user_id == current_user.id,
        Budget.category_id.is_(None),
        Budget.month_year == current_month_str
    ).first()

    budget_limit = overall_budget.amount_limit if overall_budget else None
    remaining_budget = max(Decimal("0.00"), budget_limit - this_month_spent) if budget_limit else None

    # 4. Category breakdown this month
    cat_query = db.query(
        ExpenseCategory.id,
        ExpenseCategory.name,
        ExpenseCategory.icon,
        ExpenseCategory.color,
        func.sum(Expense.amount).label("cat_total")
    ).join(Expense, Expense.category_id == ExpenseCategory.id).filter(
        Expense.payer_id == current_user.id,
        Expense.date >= current_month_start
    ).group_by(
        ExpenseCategory.id, ExpenseCategory.name, ExpenseCategory.icon, ExpenseCategory.color
    ).order_by(desc("cat_total")).all()

    total_cat_sum = sum(Decimal(str(c.cat_total)) for c in cat_query) if cat_query else Decimal("0.00")
    category_breakdown = []
    largest_category = None

    for idx, c in enumerate(cat_query):
        c_amt = Decimal(str(c.cat_total))
        if idx == 0:
            largest_category = c.name
        pct = float((c_amt / total_cat_sum) * 100) if total_cat_sum > 0 else 0.0
        category_breakdown.append(
            CategorySpend(
                category_id=c.id,
                category_name=c.name,
                icon=c.icon or "receipt",
                color=c.color or "#0d9488",
                amount=c_amt,
                percentage=round(pct, 1)
            )
        )

    # 5. Shared Balances (owed to others, owed by others)
    # Total user has paid on shared expenses
    user_paid_shared = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == current_user.id,
        or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None))
    ).scalar() or Decimal("0.00")
    user_paid_shared = Decimal(str(user_paid_shared))

    # Total allocated to user on shared expenses
    user_allocated = db.query(func.coalesce(func.sum(ExpenseSplit.allocated_amount), 0)).join(
        Expense, Expense.id == ExpenseSplit.expense_id
    ).filter(
        ExpenseSplit.user_id == current_user.id,
        or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None))
    ).scalar() or Decimal("0.00")
    user_allocated = Decimal(str(user_allocated))

    # Completed settlements sent and received
    settled_sent = db.query(func.coalesce(func.sum(Settlement.amount), 0)).filter(
        Settlement.payer_id == current_user.id,
        Settlement.status == "COMPLETED"
    ).scalar() or Decimal("0.00")
    settled_sent = Decimal(str(settled_sent))

    settled_recv = db.query(func.coalesce(func.sum(Settlement.amount), 0)).filter(
        Settlement.payee_id == current_user.id,
        Settlement.status == "COMPLETED"
    ).scalar() or Decimal("0.00")
    settled_recv = Decimal(str(settled_recv))

    net_balance = (user_paid_shared + settled_sent) - (user_allocated + settled_recv)
    total_owed_to_others = abs(net_balance) if net_balance < 0 else Decimal("0.00")
    total_owed_by_others = net_balance if net_balance > 0 else Decimal("0.00")

    # 6. Recent expenses
    recent = db.query(Expense).filter(
        or_(Expense.payer_id == current_user.id, Expense.creator_id == current_user.id)
    ).order_by(desc(Expense.date), desc(Expense.id)).limit(8).all()
    recent_out = [ExpenseOut.model_validate(e) for e in recent]

    # 7. Spending trend (last 6 months)
    spending_trend = []
    for i in range(5, -1, -1):
        m_date = now - timedelta(days=i * 30)
        m_str = m_date.strftime("%Y-%m")
        y, m = m_date.year, m_date.month
        m_start = datetime(y, m, 1, tzinfo=timezone.utc)
        m_end = datetime(y + 1, 1, 1, tzinfo=timezone.utc) if m == 12 else datetime(y, m + 1, 1, tzinfo=timezone.utc)

        p_spent = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
            Expense.payer_id == current_user.id,
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None),
            Expense.date >= m_start,
            Expense.date < m_end
        ).scalar() or Decimal("0.00")

        g_spent = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
            Expense.payer_id == current_user.id,
            or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None)),
            Expense.date >= m_start,
            Expense.date < m_end
        ).scalar() or Decimal("0.00")

        p_spent = Decimal(str(p_spent))
        g_spent = Decimal(str(g_spent))

        spending_trend.append(
            MonthlyTrend(
                month=m_str,
                personal_amount=p_spent,
                group_amount=g_spent,
                total_amount=p_spent + g_spent
            )
        )

    return DashboardSummary(
        total_personal_spending_this_month=this_month_spent,
        previous_month_spending=prev_month_spent,
        month_over_month_change_pct=round(change_pct, 1),
        remaining_monthly_budget=remaining_budget,
        monthly_budget_limit=budget_limit,
        largest_category=largest_category,
        total_owed_to_others=total_owed_to_others,
        total_owed_by_others=total_owed_by_others,
        recent_expenses=recent_out,
        category_breakdown=category_breakdown,
        spending_trend=spending_trend
    )
