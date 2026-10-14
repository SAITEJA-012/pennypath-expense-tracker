import re
from datetime import datetime, date, timedelta, timezone
from decimal import Decimal
from typing import Optional, List, Dict
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.config import settings
from app.models.expense import Expense, ExpenseCategory
from app.models.budget import Budget
from app.schemas.ai import (
    NaturalLanguageParseResult,
    CategorizeResult,
    SpendingInsightsResponse,
    SpendingInsightItem,
    DuplicateCheckResult
)

# Rule-based category keyword matching database
CATEGORY_KEYWORDS = {
    "Food & Dining": [
        "dinner", "lunch", "breakfast", "food", "restaurant", "cafe", "coffee", "starbucks",
        "pizza", "burger", "mcdonalds", "kfc", "dominos", "swiggy", "zomato", "biryani",
        "snack", "bakery", "subway", "meal", "bar", "pub", "drinks", "dining"
    ],
    "Transportation": [
        "uber", "ola", "taxi", "cab", "metro", "bus", "train", "flight", "fuel", "petrol",
        "diesel", "gas", "parking", "toll", "auto", "rapido", "commute", "fare"
    ],
    "Groceries": [
        "groceries", "supermarket", "walmart", "blinkit", "zepto", "instamart", "bigbasket",
        "vegetables", "fruits", "milk", "bread", "ration", "provisions", "market"
    ],
    "Shopping": [
        "amazon", "flipkart", "myntra", "clothes", "shoes", "mall", "electronics",
        "apple", "zara", "h&m", "gadget", "watch", "dress", "purchase", "shopping"
    ],
    "Entertainment": [
        "movie", "cinema", "netflix", "spotify", "prime", "game", "gaming", "concert",
        "theatre", "show", "amusement", "bowling", "club", "party"
    ],
    "Utilities": [
        "electricity", "water", "wifi", "internet", "broadband", "mobile", "recharge",
        "airtel", "jio", "gas bill", "utility", "maintenance", "rent"
    ],
    "Travel": [
        "hotel", "airbnb", "resort", "booking", "trip", "flight ticket", "sightseeing",
        "tour", "vacation", "luggage", "passport", "visa"
    ],
    "Health": [
        "doctor", "hospital", "pharmacy", "medicine", "clinic", "dental", "gym", "fitness",
        "yoga", "lab", "test", "apollo", "medplus"
    ]
}

def parse_natural_language_expense(text: str, categories: List[ExpenseCategory]) -> NaturalLanguageParseResult:
    """
    Parses conversational text into structured expense fields using intelligent regex heuristics.
    e.g.: "Spent ₹450 on dinner yesterday at KFC" or "Taxi to airport 850 today"
    """
    clean_text = text.strip()
    
    # 1. Extract Amount
    # Matches ₹450, Rs. 450, INR 450, 450.00, $450
    amount_match = re.search(r'(?:₹|rs\.?|inr|\$)?\s*(\d+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr|\$)?', clean_text, re.IGNORECASE)
    amount = None
    if amount_match:
        try:
            amount = Decimal(amount_match.group(1))
        except Exception:
            pass

    # 2. Extract Date
    target_date = date.today()
    lower = clean_text.lower()
    if "yesterday" in lower:
        target_date = date.today() - timedelta(days=1)
    elif "day before yesterday" in lower:
        target_date = date.today() - timedelta(days=2)
    elif "today" in lower:
        target_date = date.today()
    else:
        # Match YYYY-MM-DD or DD/MM/YYYY
        date_match = re.search(r'(\d{4}-\d{2}-\d{2})|(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})', clean_text)
        if date_match:
            try:
                date_str = date_match.group(0)
                if "-" in date_str and len(date_str) == 10:
                    target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            except Exception:
                pass

    # 3. Extract Merchant (patterns: "at KFC", "from Starbucks", "to Uber")
    merchant = None
    merchant_match = re.search(r'\b(?:at|from|via)\s+([A-Za-z0-9\s&]+?)(?:\s+(?:yesterday|today|on|\d)|$)', clean_text, re.IGNORECASE)
    if merchant_match:
        merchant = merchant_match.group(1).strip()

    # 4. Determine Category
    matched_cat = None
    best_score = 0
    for cat_name, keywords in CATEGORY_KEYWORDS.items():
        score = sum(1 for kw in keywords if re.search(r'\b' + re.escape(kw) + r'\b', lower))
        if score > best_score:
            best_score = score
            matched_cat = cat_name

    category_id = None
    category_name = None
    if matched_cat and categories:
        for c in categories:
            if c.name.lower() == matched_cat.lower():
                category_id = c.id
                category_name = c.name
                break

    if not category_id and categories:
        # Fallback to first category or "Other"
        for c in categories:
            if c.name.lower() == "other":
                category_id = c.id
                category_name = c.name
                break
        if not category_id:
            category_id = categories[0].id
            category_name = categories[0].name

    # 5. Extract Title
    # Remove amount and prepositions to get clean title
    title_candidate = re.sub(r'(?:spent|paid|bought|expense of)\s*', '', clean_text, flags=re.IGNORECASE)
    title_candidate = re.sub(r'(?:₹|rs\.?|inr|\$)?\s*\d+(?:\.\d{1,2})?\s*(?:₹|rs\.?|inr|\$)?', '', title_candidate, flags=re.IGNORECASE)
    title_candidate = re.sub(r'\b(?:yesterday|today|day before yesterday)\b', '', title_candidate, flags=re.IGNORECASE)
    title_candidate = re.sub(r'\s+', ' ', title_candidate).strip()

    title = title_candidate.capitalize() if title_candidate and len(title_candidate) > 2 else (f"{matched_cat or 'Expense'} payment")

    return NaturalLanguageParseResult(
        title=title,
        amount=amount,
        currency="INR",
        date=target_date,
        category_id=category_id,
        category_name=category_name,
        merchant=merchant,
        notes=f"Auto-parsed from: \"{clean_text}\"",
        confidence=0.92 if amount and category_id else 0.75
    )

def categorize_expense(title: str, merchant: Optional[str], categories: List[ExpenseCategory]) -> CategorizeResult:
    """
    Suggests category for given title and merchant with confidence score.
    """
    combined = f"{title} {merchant or ''}".lower()
    
    for cat_name, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if kw in combined:
                matched = next((c for c in categories if c.name.lower() == cat_name.lower()), None)
                if matched:
                    return CategorizeResult(
                        category_id=matched.id,
                        category_name=matched.name,
                        confidence=0.95,
                        explanation=f"Keyword '{kw}' matched category {matched.name}"
                    )

    # Fallback to 'Other' or first
    other = next((c for c in categories if c.name.lower() == "other"), categories[0] if categories else None)
    return CategorizeResult(
        category_id=other.id if other else 1,
        category_name=other.name if other else "Other",
        confidence=0.50,
        explanation="Default category assignment (no specific keyword match)"
    )

def check_duplicate_expense(
    db: Session,
    user_id: int,
    title: str,
    amount: Decimal,
    expense_date: datetime,
    merchant: Optional[str] = None
) -> DuplicateCheckResult:
    """
    Detects potential duplicate expenses logged within a 24-hour window with matching amounts.
    """
    start_window = expense_date - timedelta(hours=24)
    end_window = expense_date + timedelta(hours=24)

    duplicates = db.query(Expense).filter(
        Expense.payer_id == user_id,
        Expense.amount == amount,
        Expense.date >= start_window,
        Expense.date <= end_window
    ).all()

    if duplicates:
        matches = [
            {
                "id": d.id,
                "title": d.title,
                "amount": float(d.amount),
                "date": d.date.isoformat(),
                "category": d.category.name if d.category else "Uncategorized"
            }
            for d in duplicates
        ]
        return DuplicateCheckResult(
            is_duplicate=True,
            potential_matches=matches,
            reason=f"Found {len(duplicates)} expense(s) with identical amount ₹{amount} recorded within 24 hours."
        )

    return DuplicateCheckResult(is_duplicate=False, potential_matches=[], reason=None)

def generate_spending_insights(db: Session, user_id: int) -> SpendingInsightsResponse:
    """
    Analyzes historical spending to produce financial health score, actionable tips, and budget advice.
    """
    now = datetime.now(timezone.utc)
    current_month_str = now.strftime("%Y-%m")
    
    # Calculate spending this month
    current_month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    
    # Previous month start & end
    if now.month == 1:
        prev_month_start = datetime(now.year - 1, 12, 1, tzinfo=timezone.utc)
        prev_month_end = datetime(now.year, 1, 1, tzinfo=timezone.utc)
    else:
        prev_month_start = datetime(now.year, now.month - 1, 1, tzinfo=timezone.utc)
        prev_month_end = current_month_start

    current_spend = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == user_id,
        Expense.date >= current_month_start
    ).scalar() or Decimal("0.00")

    prev_spend = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.payer_id == user_id,
        Expense.date >= prev_month_start,
        Expense.date < prev_month_end
    ).scalar() or Decimal("0.00")

    current_spend = Decimal(str(current_spend))
    prev_spend = Decimal(str(prev_spend))

    # Top category this month
    cat_spends = db.query(
        ExpenseCategory.name,
        func.sum(Expense.amount).label("total")
    ).join(Expense, Expense.category_id == ExpenseCategory.id).filter(
        Expense.payer_id == user_id,
        Expense.date >= current_month_start
    ).group_by(ExpenseCategory.name).order_by(func.sum(Expense.amount).desc()).all()

    insights: List[SpendingInsightItem] = []
    
    # Analyze month-over-month
    if prev_spend > Decimal("0.00"):
        diff_pct = float((current_spend - prev_spend) / prev_spend * 100)
        if diff_pct > 20:
            insights.append(
                SpendingInsightItem(
                    title="Spending Pace Higher",
                    description=f"Your expenses this month are {abs(diff_pct):.1f}% higher than the same period last month.",
                    type="WARNING"
                )
            )
        elif diff_pct < -15:
            insights.append(
                SpendingInsightItem(
                    title="Great Job Saving!",
                    description=f"Your spending is down {abs(diff_pct):.1f}% compared to last month. Keep it up!",
                    type="PRAISE"
                )
            )

    if cat_spends:
        top_name, top_amt = cat_spends[0]
        top_amt = Decimal(str(top_amt))
        pct_of_total = (float(top_amt / current_spend) * 100) if current_spend > 0 else 0
        insights.append(
            SpendingInsightItem(
                title=f"Dominant Category: {top_name}",
                description=f"{top_name} accounts for {pct_of_total:.1f}% (₹{top_amt:,.2f}) of your monthly spend.",
                type="INFO",
                category=top_name
            )
        )

    # Budget adherence check
    active_budgets = db.query(Budget).filter(
        Budget.user_id == user_id,
        Budget.month_year == current_month_str
    ).all()

    for b in active_budgets:
        b_cat_id = b.category_id
        if b_cat_id:
            b_spent = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
                Expense.payer_id == user_id,
                Expense.category_id == b_cat_id,
                Expense.date >= current_month_start
            ).scalar() or Decimal("0.00")
            b_spent = Decimal(str(b_spent))
            cat_obj = db.query(ExpenseCategory).filter(ExpenseCategory.id == b_cat_id).first()
            c_name = cat_obj.name if cat_obj else "Category"
            
            if b_spent > b.amount_limit:
                insights.append(
                    SpendingInsightItem(
                        title=f"Budget Exceeded in {c_name}",
                        description=f"You have spent ₹{b_spent:,.2f} against your limit of ₹{b.amount_limit:,.2f}.",
                        type="WARNING",
                        category=c_name
                    )
                )

    if not insights:
        insights.append(
            SpendingInsightItem(
                title="Finances on Track",
                description="Your daily spending is steady and within typical bounds.",
                type="PRAISE"
            )
        )

    # Health score (1-100)
    health_score = 85
    if current_spend > prev_spend and prev_spend > 0:
        health_score -= 10
    if len([i for i in insights if i.type == "WARNING"]) > 0:
        health_score -= 15
    health_score = max(30, min(98, health_score))

    # Recommendations
    recs = []
    for cat_name, amt in cat_spends[:3]:
        recs.append({
            "category": cat_name,
            "recommended_budget": float(Decimal(str(amt)) * Decimal("1.10")),
            "note": f"Based on recent ₹{Decimal(str(amt)):,.2f} spending pattern"
        })

    return SpendingInsightsResponse(
        summary=f"Monthly spending is ₹{current_spend:,.2f} across {len(cat_spends)} categories.",
        monthly_health_score=health_score,
        insights=insights,
        budget_recommendations=recs
    )
