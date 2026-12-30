from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from app.database import get_db
from app.models.user import User
from app.models.budget import Budget
from app.models.expense import Expense
from app.schemas.budget import BudgetCreate, BudgetUpdate, BudgetOut
from app.services.auth import get_current_user

router = APIRouter(prefix="/budgets", tags=["Budgets"])

@router.get("", response_model=List[BudgetOut])
def get_budgets(
    month_year: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not month_year:
        month_year = datetime.now(timezone.utc).strftime("%Y-%m")

    budgets = (
        db.query(Budget)
        .options(joinedload(Budget.category))
        .filter(
            Budget.user_id == current_user.id,
            Budget.month_year == month_year
        )
        .all()
    )

    if not budgets:
        return []

    # Calculate actual spent in one grouped SQL query for this month
    year, month = map(int, month_year.split("-"))
    start_dt = datetime(year, month, 1, tzinfo=timezone.utc)
    if month == 12:
        end_dt = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end_dt = datetime(year, month + 1, 1, tzinfo=timezone.utc)

    grouped_rows = (
        db.query(Expense.category_id, func.coalesce(func.sum(Expense.amount), 0))
        .filter(
            Expense.payer_id == current_user.id,
            Expense.date >= start_dt,
            Expense.date < end_dt
        )
        .group_by(Expense.category_id)
        .all()
    )
    cat_totals = {cid: Decimal(str(total or 0)) for cid, total in grouped_rows}
    overall_spent = sum(cat_totals.values(), Decimal("0.00"))

    results = []
    for b in budgets:
        spent = cat_totals.get(b.category_id, Decimal("0.00")) if b.category_id else overall_spent
        limit = b.amount_limit
        rem = max(Decimal("0.00"), limit - spent)
        pct = float((spent / limit) * 100) if limit > 0 else 0.0

        b_out = BudgetOut.model_validate(b)
        b_out.spent_amount = spent
        b_out.remaining_amount = rem
        b_out.spent_percentage = round(pct, 1)
        results.append(b_out)

    return results

@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_or_update_budget(
    data: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    existing = db.query(Budget).filter(
        Budget.user_id == current_user.id,
        Budget.category_id == data.category_id,
        Budget.month_year == data.month_year
    ).first()

    if existing:
        existing.amount_limit = data.amount_limit
        existing.alert_threshold = data.alert_threshold or 80
        db.commit()
        db.refresh(existing)
        b_out = BudgetOut.model_validate(existing)
    else:
        new_budget = Budget(
            user_id=current_user.id,
            category_id=data.category_id,
            month_year=data.month_year,
            amount_limit=data.amount_limit,
            alert_threshold=data.alert_threshold or 80
        )
        db.add(new_budget)
        db.commit()
        db.refresh(new_budget)
        b_out = BudgetOut.model_validate(new_budget)

    # Compute spent
    year, month = map(int, data.month_year.split("-"))
    start_dt = datetime(year, month, 1, tzinfo=timezone.utc)
    end_dt = datetime(year + 1, 1, 1, tzinfo=timezone.utc) if month == 12 else datetime(year, month + 1, 1, tzinfo=timezone.utc)

    exp_q = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == current_user.id,
        Expense.date >= start_dt,
        Expense.date < end_dt
    )
    if data.category_id:
        exp_q = exp_q.filter(Expense.category_id == data.category_id)

    spent = Decimal(str(exp_q.scalar() or 0.0))
    limit = b_out.amount_limit
    b_out.spent_amount = spent
    b_out.remaining_amount = max(Decimal("0.00"), limit - spent)
    b_out.spent_percentage = round(float((spent / limit) * 100), 1) if limit > 0 else 0.0

    return b_out

@router.delete("/{budget_id}")
def delete_budget(budget_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    b = db.query(Budget).filter(Budget.id == budget_id, Budget.user_id == current_user.id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Budget not found")
    db.delete(b)
    db.commit()
    return {"message": "Budget deleted successfully"}
