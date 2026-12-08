from datetime import datetime, timezone, timedelta
from decimal import Decimal
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, or_
from app.database import get_db
from app.models.user import User
from app.models.expense import Expense, ExpenseCategory, ExpenseSplit
from app.models.budget import Budget
from app.models.settlement import Settlement
from app.models.group import Group, GroupMember
from app.schemas.analytics import (
    DashboardSummary, CategorySpend, MonthlyTrend,
    ReportsResponse, ReportMemberSpend, ReportTransactionItem
)
from app.schemas.expense import ExpenseOut
from app.services.auth import get_current_user

router = APIRouter(prefix="/analytics", tags=["Analytics"])

def _get_income_category_ids(db: Session):
    income_cats = db.query(ExpenseCategory.id).filter(
        or_(
            ExpenseCategory.name.ilike("%income%"),
            ExpenseCategory.name.ilike("%salary%"),
            ExpenseCategory.name.ilike("%freelance%"),
            ExpenseCategory.name.ilike("%investment%"),
            ExpenseCategory.name.ilike("%dividend%"),
            ExpenseCategory.name.ilike("%deposit%")
        )
    ).all()
    return [c[0] for c in income_cats]

def _parse_iso_date_start(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str:
        return None
    try:
        clean = date_str.strip()[:10]
        dt = datetime.strptime(clean, "%Y-%m-%d")
        return dt.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc)
    except ValueError:
        return None

def _parse_iso_date_end(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str:
        return None
    try:
        clean = date_str.strip()[:10]
        dt = datetime.strptime(clean, "%Y-%m-%d")
        return dt.replace(hour=23, minute=59, second=59, microsecond=999999, tzinfo=timezone.utc)
    except ValueError:
        return None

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

    # Find income categories to exclude from spending / expenses metrics
    income_cat_ids = _get_income_category_ids(db)

    def _individual_spend_in_range(start_dt: datetime, end_dt: Optional[datetime] = None) -> Decimal:
        # 1. Personal expenses
        p_q = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
            or_(Expense.payer_id == current_user.id, Expense.creator_id == current_user.id),
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None),
            Expense.date >= start_dt
        )
        if end_dt:
            p_q = p_q.filter(Expense.date < end_dt)
        if income_cat_ids:
            p_q = p_q.filter(Expense.category_id.notin_(income_cat_ids))
        p_amt = Decimal(str(p_q.scalar() or Decimal("0.00")))

        # 2. User's split shares in shared/group expenses
        s_q = db.query(func.coalesce(func.sum(ExpenseSplit.allocated_amount), 0)).join(
            Expense, Expense.id == ExpenseSplit.expense_id
        ).filter(
            ExpenseSplit.user_id == current_user.id,
            or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None)),
            Expense.date >= start_dt
        )
        if end_dt:
            s_q = s_q.filter(Expense.date < end_dt)
        if income_cat_ids:
            s_q = s_q.filter(Expense.category_id.notin_(income_cat_ids))
        s_amt = Decimal(str(s_q.scalar() or Decimal("0.00")))
        return p_amt + s_amt

    # 1. Total individual spending this month (personal + group split shares)
    this_month_spent = _individual_spend_in_range(current_month_start)

    # 2. Previous month individual spending
    prev_month_spent = _individual_spend_in_range(prev_month_start, prev_month_end)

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

    # 4. Category breakdown this month (personal + user's split share from groups)
    cat_agg = {}
    personal_exps = db.query(Expense).filter(
        or_(Expense.payer_id == current_user.id, Expense.creator_id == current_user.id),
        Expense.group_id.is_(None),
        Expense.trip_id.is_(None),
        Expense.date >= current_month_start
    )
    if income_cat_ids:
        personal_exps = personal_exps.filter(Expense.category_id.notin_(income_cat_ids))
    for exp in personal_exps.all():
        cid = exp.category_id
        if cid not in cat_agg:
            cat_agg[cid] = {
                "cat": exp.category,
                "amount": Decimal("0.00"),
                "count": 0
            }
        cat_agg[cid]["amount"] += Decimal(str(exp.amount))
        cat_agg[cid]["count"] += 1

    split_exps = db.query(ExpenseSplit).join(Expense, Expense.id == ExpenseSplit.expense_id).filter(
        ExpenseSplit.user_id == current_user.id,
        or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None)),
        Expense.date >= current_month_start
    )
    if income_cat_ids:
        split_exps = split_exps.filter(Expense.category_id.notin_(income_cat_ids))
    for sp in split_exps.all():
        exp = sp.expense
        cid = exp.category_id
        if cid not in cat_agg:
            cat_agg[cid] = {
                "cat": exp.category,
                "amount": Decimal("0.00"),
                "count": 0
            }
        cat_agg[cid]["amount"] += Decimal(str(sp.allocated_amount))
        cat_agg[cid]["count"] += 1

    sorted_cats = sorted(cat_agg.values(), key=lambda x: x["amount"], reverse=True)
    total_cat_sum = sum((item["amount"] for item in sorted_cats), Decimal("0.00"))
    category_breakdown = []
    largest_category = None

    for idx, item in enumerate(sorted_cats):
        c_amt = item["amount"]
        cat_obj = item["cat"]
        if idx == 0 and cat_obj:
            largest_category = cat_obj.name
        pct = float((c_amt / total_cat_sum) * 100) if total_cat_sum > 0 else 0.0
        category_breakdown.append(
            CategorySpend(
                category_id=cat_obj.id if cat_obj else 0,
                category_name=cat_obj.name if cat_obj else "General",
                icon=(cat_obj.icon if cat_obj else None) or "receipt",
                color=(cat_obj.color if cat_obj else None) or "#0d9488",
                amount=c_amt,
                percentage=round(pct, 1),
                count=int(item["count"])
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

        p_q = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
            Expense.payer_id == current_user.id,
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None),
            Expense.date >= m_start,
            Expense.date < m_end
        )
        if income_cat_ids:
            p_q = p_q.filter(Expense.category_id.notin_(income_cat_ids))
        p_spent = Decimal(str(p_q.scalar() or Decimal("0.00")))

        g_q = db.query(func.coalesce(func.sum(ExpenseSplit.allocated_amount), 0)).join(
            Expense, Expense.id == ExpenseSplit.expense_id
        ).filter(
            ExpenseSplit.user_id == current_user.id,
            or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None)),
            Expense.date >= m_start,
            Expense.date < m_end
        )
        if income_cat_ids:
            g_q = g_q.filter(Expense.category_id.notin_(income_cat_ids))
        g_spent = Decimal(str(g_q.scalar() or Decimal("0.00")))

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


@router.get("/reports", response_model=ReportsResponse)
def get_reports(
    report_scope: str = Query("INDIVIDUAL", pattern="^(INDIVIDUAL|GROUP)$"),
    group_id: Optional[int] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    scope = (report_scope or "INDIVIDUAL").upper()
    start_dt = _parse_iso_date_start(start_date)
    end_dt = _parse_iso_date_end(end_date)
    income_cat_ids = _get_income_category_ids(db)

    cat_agg = {}
    trend_map = {}  # key -> {"personal": Decimal, "group": Decimal}
    transactions_out = []
    member_breakdown = []

    use_daily_trend = False
    if start_dt and end_dt and (end_dt - start_dt).days <= 35:
        use_daily_trend = True

    def _add_trend_point(dt_val: datetime, p_amt: Decimal, g_amt: Decimal):
        key = dt_val.strftime("%Y-%m-%d") if use_daily_trend else dt_val.strftime("%Y-%m")
        if key not in trend_map:
            trend_map[key] = {"personal": Decimal("0.00"), "group": Decimal("0.00")}
        trend_map[key]["personal"] += p_amt
        trend_map[key]["group"] += g_amt

    def _add_cat_point(cat_obj, amt: Decimal):
        cid = cat_obj.id if cat_obj else 0
        if cid not in cat_agg:
            cat_agg[cid] = {
                "id": cid,
                "name": cat_obj.name if cat_obj else "General",
                "icon": (cat_obj.icon if cat_obj else None) or "receipt",
                "color": (cat_obj.color if cat_obj else None) or "#6366f1",
                "amount": Decimal("0.00"),
                "count": 0
            }
        cat_agg[cid]["amount"] += amt
        cat_agg[cid]["count"] += 1

    personal_total = Decimal("0.00")
    shared_split_total = Decimal("0.00")
    group_name_out = None

    if scope == "INDIVIDUAL":
        # 1. Personal expenses
        p_query = db.query(Expense).filter(
            or_(Expense.payer_id == current_user.id, Expense.creator_id == current_user.id),
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None)
        )
        if income_cat_ids:
            p_query = p_query.filter(Expense.category_id.notin_(income_cat_ids))
        if start_dt:
            p_query = p_query.filter(Expense.date >= start_dt)
        if end_dt:
            p_query = p_query.filter(Expense.date <= end_dt)

        for exp in p_query.order_by(desc(Expense.date)).all():
            amt = Decimal(str(exp.amount))
            personal_total += amt
            _add_cat_point(exp.category, amt)
            _add_trend_point(exp.date, amt, Decimal("0.00"))
            transactions_out.append(
                ReportTransactionItem(
                    id=exp.id,
                    title=exp.title,
                    date=exp.date.isoformat(),
                    category_name=exp.category.name if exp.category else "General",
                    category_color=(exp.category.color if exp.category else None) or "#6366f1",
                    scope="Personal",
                    group_name=None,
                    payer_name=exp.payer.full_name if exp.payer else current_user.full_name,
                    total_bill_amount=amt,
                    effective_amount=amt,
                    split_method=exp.split_method or "EQUAL"
                )
            )

        # 2. User's group/trip split shares
        s_query = db.query(ExpenseSplit).join(Expense, Expense.id == ExpenseSplit.expense_id).filter(
            ExpenseSplit.user_id == current_user.id,
            or_(Expense.group_id.isnot(None), Expense.trip_id.isnot(None))
        )
        if income_cat_ids:
            s_query = s_query.filter(Expense.category_id.notin_(income_cat_ids))
        if start_dt:
            s_query = s_query.filter(Expense.date >= start_dt)
        if end_dt:
            s_query = s_query.filter(Expense.date <= end_dt)

        for sp in s_query.all():
            exp = sp.expense
            split_amt = Decimal(str(sp.allocated_amount))
            shared_split_total += split_amt
            _add_cat_point(exp.category, split_amt)
            _add_trend_point(exp.date, Decimal("0.00"), split_amt)
            grp_name = exp.group.name if exp.group else (exp.trip.name if exp.trip else "Shared")
            transactions_out.append(
                ReportTransactionItem(
                    id=exp.id,
                    title=exp.title,
                    date=exp.date.isoformat(),
                    category_name=exp.category.name if exp.category else "General",
                    category_color=(exp.category.color if exp.category else None) or "#6366f1",
                    scope="Group Split" if exp.group_id else "Trip Split",
                    group_name=grp_name,
                    payer_name=exp.payer.full_name if exp.payer else "Member",
                    total_bill_amount=Decimal(str(exp.amount)),
                    effective_amount=split_amt,
                    split_method=exp.split_method or "EQUAL"
                )
            )

        transactions_out.sort(key=lambda t: t.date, reverse=True)
        total_spend = personal_total + shared_split_total

    else:
        # GROUP REPORT
        user_group_ids = [
            gm.group_id
            for gm in db.query(GroupMember).filter(GroupMember.user_id == current_user.id).all()
        ]
        if group_id is not None:
            if group_id not in user_group_ids:
                raise HTTPException(status_code=403, detail="Not authorized to view report for this group")
            target_group_ids = [group_id]
            grp = db.query(Group).filter(Group.id == group_id).first()
            group_name_out = grp.name if grp else None
        else:
            target_group_ids = user_group_ids
            group_name_out = "All My Groups"

        if not target_group_ids:
            total_spend = Decimal("0.00")
        else:
            g_query = db.query(Expense).filter(Expense.group_id.in_(target_group_ids))
            if income_cat_ids:
                g_query = g_query.filter(Expense.category_id.notin_(income_cat_ids))
            if start_dt:
                g_query = g_query.filter(Expense.date >= start_dt)
            if end_dt:
                g_query = g_query.filter(Expense.date <= end_dt)

            exps = g_query.order_by(desc(Expense.date)).all()

            member_stats = {}
            group_members = db.query(GroupMember).filter(GroupMember.group_id.in_(target_group_ids)).all()
            for gm in group_members:
                if gm.user and gm.user_id not in member_stats:
                    member_stats[gm.user_id] = {
                        "user_id": gm.user_id,
                        "full_name": gm.user.full_name,
                        "username": gm.user.username,
                        "paid": Decimal("0.00"),
                        "share": Decimal("0.00")
                    }

            total_spend = Decimal("0.00")
            for exp in exps:
                amt = Decimal(str(exp.amount))
                total_spend += amt
                shared_split_total += amt
                _add_cat_point(exp.category, amt)
                _add_trend_point(exp.date, Decimal("0.00"), amt)

                if exp.payer_id in member_stats:
                    member_stats[exp.payer_id]["paid"] += amt
                for sp in exp.splits:
                    if sp.user_id in member_stats:
                        member_stats[sp.user_id]["share"] += Decimal(str(sp.allocated_amount))

                transactions_out.append(
                    ReportTransactionItem(
                        id=exp.id,
                        title=exp.title,
                        date=exp.date.isoformat(),
                        category_name=exp.category.name if exp.category else "General",
                        category_color=(exp.category.color if exp.category else None) or "#6366f1",
                        scope="Group",
                        group_name=exp.group.name if exp.group else None,
                        payer_name=exp.payer.full_name if exp.payer else "Member",
                        total_bill_amount=amt,
                        effective_amount=amt,
                        split_method=exp.split_method or "EQUAL"
                    )
                )

            for m in member_stats.values():
                net = m["paid"] - m["share"]
                member_breakdown.append(
                    ReportMemberSpend(
                        user_id=m["user_id"],
                        full_name=m["full_name"],
                        username=m["username"],
                        total_paid=m["paid"],
                        fair_share=m["share"],
                        net_balance=net
                    )
                )
            member_breakdown.sort(key=lambda m: m.total_paid, reverse=True)

    sorted_cats = sorted(cat_agg.values(), key=lambda x: x["amount"], reverse=True)
    category_breakdown = []
    largest_category = None
    for idx, c in enumerate(sorted_cats):
        if idx == 0:
            largest_category = c["name"]
        pct = float((c["amount"] / total_spend) * 100) if total_spend > 0 else 0.0
        category_breakdown.append(
            CategorySpend(
                category_id=c["id"],
                category_name=c["name"],
                icon=c["icon"],
                color=c["color"],
                amount=c["amount"],
                percentage=round(pct, 1),
                count=c["count"]
            )
        )

    trend_list = []
    for k in sorted(trend_map.keys()):
        p = trend_map[k]["personal"]
        g = trend_map[k]["group"]
        trend_list.append(
            MonthlyTrend(
                month=k,
                personal_amount=p,
                group_amount=g,
                total_amount=p + g
            )
        )

    return ReportsResponse(
        report_scope=scope,
        group_id=group_id,
        group_name=group_name_out,
        start_date=start_date,
        end_date=end_date,
        total_spend=total_spend,
        personal_spend=personal_total,
        shared_split_spend=shared_split_total,
        transaction_count=len(transactions_out),
        largest_category=largest_category,
        category_breakdown=category_breakdown,
        trend=trend_list,
        member_breakdown=member_breakdown,
        transactions=transactions_out
    )
