import re
import json
import base64
import httpx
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
    DuplicateCheckResult,
    ReceiptScanResult,
    ReceiptItem
)

# Rule-based category keyword matching database
CATEGORY_KEYWORDS = {
    "Food & Dining": [
        "dinner", "lunch", "breakfast", "food", "restaurant", "cafe", "coffee", "starbucks",
        "pizza", "burger", "mcdonalds", "kfc", "dominos", "swiggy", "zomato", "biryani",
        "snack", "bakery", "subway", "meal", "bar", "pub", "drinks", "dining", "tea", "chai"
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
    "Utilities & Bills": [
        "electricity", "water", "wifi", "internet", "broadband", "mobile", "recharge",
        "airtel", "jio", "gas bill", "utility", "maintenance", "rent", "bill"
    ],
    "Travel & Stays": [
        "hotel", "airbnb", "resort", "booking", "trip", "flight ticket", "sightseeing",
        "tour", "vacation", "luggage", "passport", "visa", "room", "stay", "makemytrip", "agoda"
    ],
    "Health & Medical": [
        "doctor", "hospital", "pharmacy", "medicine", "clinic", "dental", "gym", "fitness",
        "yoga", "lab", "test", "apollo", "medplus"
    ],
    "Salary & Income": [
        "salary", "payroll", "stipend", "bonus", "pension", "compensation"
    ],
    "Freelance & Business": [
        "freelance", "upwork", "fiverr", "client", "consulting", "contract", "invoice"
    ],
    "Investments & Dividends": [
        "dividend", "stock", "mutual fund", "crypto", "interest", "deposit", "shares"
    ]
}

def _match_group_from_text(clean_text: str, user_groups: List) -> tuple:
    """
    Detects whether the text targets a group/shared workspace (e.g. 'for group apartment')
    and returns (scope, matched_group, text_without_group_clause).
    """
    if not user_groups:
        user_groups = []

    stop_words = {"group", "room", "trip", "shared", "share", "split", "for", "in", "to", "under", "the", "with", "my", "our", "and"}

    def match_group_name(fragment: str):
        frag_l = fragment.strip().lower()
        if not frag_l:
            return None
        # 1. Exact or direct substring match
        for g in user_groups:
            gname = (g.name or "").strip().lower()
            if not gname:
                continue
            if frag_l == gname or frag_l in gname or gname in frag_l:
                return g
        # 2. Meaningful token overlap (e.g. "apartment" -> "Apartment 4B Roommates")
        frag_tokens = [t for t in re.findall(r"[a-z0-9]+", frag_l) if len(t) >= 3 and t not in stop_words]
        best_group = None
        best_hits = 0
        for g in user_groups:
            g_tokens = set(t for t in re.findall(r"[a-z0-9]+", (g.name or "").lower()) if len(t) >= 3)
            hits = sum(1 for t in frag_tokens if any(t in gt or gt in t for gt in g_tokens))
            if hits > best_hits:
                best_hits = hits
                best_group = g
        return best_group

    # Explicit pattern: "for group <name>", "in group <name>", "for room <name>", "for trip <name>"
    explicit_pat = re.compile(
        r'\b(?:for|in|to|under)?\s*(?:the\s+)?(?:group|room|trip)\s+([A-Za-z0-9][A-Za-z0-9\s&-]{1,40}?)(?=\s+(?:yesterday|today|day\s+before\s+yesterday|on\s+\d)|\s*$)',
        re.IGNORECASE
    )
    m = explicit_pat.search(clean_text)
    if m:
        candidate = m.group(1).strip()
        matched = match_group_name(candidate)
        stripped = (clean_text[:m.start()] + " " + clean_text[m.end():]).strip()
        stripped = re.sub(r'\s+', ' ', stripped)
        if matched:
            return "GROUP", matched, stripped
        # Still explicitly mentioned "group <something>" even if fuzzy match failed
        fallback_group = user_groups[0] if len(user_groups) == 1 else None
        return "GROUP", fallback_group, stripped

    # Generic "for <group_name>" (without the word "group") if it matches an existing user group
    for_pat = re.compile(
        r'\b(?:for|in)\s+([A-Za-z0-9][A-Za-z0-9\s&-]{2,40}?)(?=\s+(?:yesterday|today|day\s+before\s+yesterday|on\s+\d)|\s*$)',
        re.IGNORECASE
    )
    for fm in for_pat.finditer(clean_text):
        candidate = fm.group(1).strip()
        matched = match_group_name(candidate)
        if matched:
            stripped = (clean_text[:fm.start()] + " " + clean_text[fm.end():]).strip()
            stripped = re.sub(r'\s+', ' ', stripped)
            return "GROUP", matched, stripped

    # Bare keyword ("for group", "in group", "shared", "split with roommates")
    bare_group_pat = re.compile(r'\b(?:for\s+(?:a\s+|the\s+)?group|in\s+(?:a\s+|the\s+)?group|shared\s+expense|split\s+bill)\b', re.IGNORECASE)
    bm = bare_group_pat.search(clean_text)
    if bm:
        stripped = (clean_text[:bm.start()] + " " + clean_text[bm.end():]).strip()
        stripped = re.sub(r'\s+', ' ', stripped)
        fallback_group = user_groups[0] if len(user_groups) == 1 else None
        return "GROUP", fallback_group, stripped

    return "PERSONAL", None, clean_text


def parse_natural_language_expense(text: str, categories: List[ExpenseCategory], user_groups: Optional[List] = None) -> NaturalLanguageParseResult:
    """
    Parses conversational text into structured expense fields using intelligent regex heuristics.
    e.g.: "Spent ₹450 on dinner yesterday at KFC" or "Paid 500 at Biryani for group apartment"
    """
    clean_text = text.strip()
    scope, matched_group, working_text = _match_group_from_text(clean_text, user_groups or [])
    if not working_text:
        working_text = clean_text

    # 1. Extract Amount
    # Matches ₹450, Rs. 450, INR 450, 450.00, $450
    amount_match = re.search(r'(?:₹|rs\.?|inr|\$)?\s*(\d+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr|\$)?', working_text, re.IGNORECASE)
    amount = None
    if amount_match:
        try:
            amount = Decimal(amount_match.group(1))
        except Exception:
            pass

    # 2. Extract Date
    target_date = date.today()
    lower = working_text.lower()
    if "yesterday" in lower:
        target_date = date.today() - timedelta(days=1)
    elif "day before yesterday" in lower:
        target_date = date.today() - timedelta(days=2)
    elif "today" in lower:
        target_date = date.today()
    else:
        # Match YYYY-MM-DD or DD/MM/YYYY
        date_match = re.search(r'(\d{4}-\d{2}-\d{2})|(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})', working_text)
        if date_match:
            try:
                date_str = date_match.group(0)
                if "-" in date_str and len(date_str) == 10:
                    target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            except Exception:
                pass

    # 3. Extract Merchant (patterns: "at KFC", "from Starbucks", "via Uber")
    merchant = None
    merchant_match = re.search(r'\b(?:at|from|via)\s+([A-Za-z0-9\s&]+?)(?:\s+(?:yesterday|today|on|for|in|\d)|$)', working_text, re.IGNORECASE)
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
            if (c.name.lower() == matched_cat.lower() or 
                matched_cat.lower() in c.name.lower() or 
                c.name.lower() in matched_cat.lower() or
                c.name.lower().split()[0] == matched_cat.lower().split()[0]):
                category_id = c.id
                category_name = c.name
                break

    if not category_id and categories:
        # Fallback to "Other" or first non-income category
        for c in categories:
            if c.name.lower() == "other":
                category_id = c.id
                category_name = c.name
                break
        if not category_id:
            non_inc = [c for c in categories if not any(x in c.name.lower() for x in ['income', 'salary', 'freelance', 'investment'])]
            chosen = non_inc[0] if non_inc else categories[0]
            category_id = chosen.id
            category_name = chosen.name

    # 5. Extract Title
    # Remove amount and prepositions to get clean title
    title_candidate = re.sub(r'(?:spent|paid|bought|expense of)\s*', '', working_text, flags=re.IGNORECASE)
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
        confidence=0.92 if amount and category_id else 0.75,
        scope=scope,
        group_id=matched_group.id if matched_group else None,
        group_name=matched_group.name if matched_group else None,
    )

def categorize_expense(title: str, merchant: Optional[str], categories: List[ExpenseCategory]) -> CategorizeResult:
    """
    Suggests category for given title and merchant with confidence score.
    """
    combined = f"{title} {merchant or ''}".lower()
    
    for cat_name, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if re.search(r'\b' + re.escape(kw) + r'\b', combined) or (len(kw) > 3 and kw in combined):
                matched = next((
                    c for c in categories 
                    if c.name.lower() == cat_name.lower() or 
                       cat_name.lower() in c.name.lower() or 
                       c.name.lower() in cat_name.lower() or
                       c.name.lower().split()[0] == cat_name.lower().split()[0]
                ), None)
                if matched:
                    return CategorizeResult(
                        category_id=matched.id,
                        category_name=matched.name,
                        confidence=0.95,
                        explanation=f"Keyword '{kw}' matched category {matched.name}"
                    )

    # Fallback to 'Other' or first non-income category
    non_inc = [c for c in categories if not any(x in c.name.lower() for x in ['income', 'salary', 'freelance', 'investment'])]
    other = next((c for c in non_inc if c.name.lower() == "other"), non_inc[0] if non_inc else (categories[0] if categories else None))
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


POPULAR_MERCHANTS = [
    ("D-Mart", ["dmart", "d-mart", "dhart", "avenue supermart", "avenue supermarts"], "Groceries"),
    ("Reliance Smart", ["reliance retail", "reliance smart", "reliance fresh", "smart point"], "Groceries"),
    ("BigBasket", ["bigbasket", "innovative retail"], "Groceries"),
    ("Blinkit", ["blinkit", "grofers"], "Groceries"),
    ("Zepto", ["zepto", "kiranakart"], "Groceries"),
    ("Instamart", ["instamart", "swiggy instamart"], "Groceries"),
    ("Spencer's", ["spencer's", "spencers retail"], "Groceries"),
    ("More Retail", ["more retail", "more supermarket", "more megastore"], "Groceries"),
    ("Nature's Basket", ["nature's basket", "natures basket"], "Groceries"),
    ("Walmart", ["walmart"], "Groceries"),
    ("Costco", ["costco"], "Groceries"),
    ("Target", ["target"], "Groceries"),
    ("Starbucks", ["starbucks", "tata starbucks"], "Food & Dining"),
    ("Blue Tokai Coffee", ["blue tokai"], "Food & Dining"),
    ("Third Wave Coffee", ["third wave"], "Food & Dining"),
    ("McDonald's", ["mcdonald's", "mcdonalds", "hardcastle"], "Food & Dining"),
    ("KFC", ["kfc", "yum restaurants", "sapphire foods", "devyani"], "Food & Dining"),
    ("Domino's Pizza", ["domino's", "dominos", "jubilant foodworks"], "Food & Dining"),
    ("Pizza Hut", ["pizza hut"], "Food & Dining"),
    ("Subway", ["subway"], "Food & Dining"),
    ("Burger King", ["burger king", "restaurant brands"], "Food & Dining"),
    ("Swiggy", ["swiggy", "bundl technologies"], "Food & Dining"),
    ("Zomato", ["zomato", "eternal"], "Food & Dining"),
    ("Haldiram's", ["haldiram", "haldirams"], "Food & Dining"),
    ("Chai Point", ["chai point", "mountain trail"], "Food & Dining"),
    ("Chaayos", ["chaayos", "sunshine teahouse"], "Food & Dining"),
    ("Shell Fuel", ["shell", "shell petrol", "shell india"], "Transportation"),
    ("Indian Oil", ["indian oil", "indianoil", "iocl"], "Transportation"),
    ("Bharat Petroleum", ["bharat petroleum", "bpcl"], "Transportation"),
    ("Hindustan Petroleum", ["hindustan petroleum", "hpcl", "hp petrol"], "Transportation"),
    ("Uber", ["uber"], "Transportation"),
    ("Ola", ["ola", "ani technologies"], "Transportation"),
    ("Rapido", ["rapido", "roppen"], "Transportation"),
    ("Apollo Pharmacy", ["apollo pharmacy", "apollo hospitals"], "Health & Medical"),
    ("MedPlus", ["medplus", "optival"], "Health & Medical"),
    ("Netmeds", ["netmeds"], "Health & Medical"),
    ("PharmEasy", ["pharmeasy", "api holdings"], "Health & Medical"),
    ("Tata 1mg", ["1mg", "tata 1mg"], "Health & Medical"),
    ("Amazon", ["amazon", "amazon pay"], "Shopping"),
    ("Flipkart", ["flipkart"], "Shopping"),
    ("Myntra", ["myntra"], "Shopping"),
    ("Zara", ["zara", "inditex"], "Shopping"),
    ("H&M", ["h&m", "hennes"], "Shopping"),
    ("Uniqlo", ["uniqlo"], "Shopping"),
    ("Croma", ["croma", "infiniti retail"], "Shopping"),
    ("Reliance Digital", ["reliance digital"], "Shopping"),
    ("Apple", ["apple india", "apple store"], "Shopping"),
    ("Decathlon", ["decathlon"], "Shopping")
]


def parse_receipt_text(text: str, categories: List[ExpenseCategory]) -> ReceiptScanResult:
    """
    Parses unstructured OCR receipt text into structured expense data (merchant, amount, date, tax, items, category).
    Works offline with heuristics matching standard supermarket, restaurant, fuel, and retail formats.
    """
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    if not lines:
        return ReceiptScanResult(
            title="Scanned Receipt",
            raw_text=text,
            engine_used="TESSERACT_OCR"
        )

    lower_text = text.lower()

    # 1. Merchant & Category Detection via Known Retail Brands
    merchant = None
    category_name = None
    category_id = None

    for brand_name, aliases, cat_label in POPULAR_MERCHANTS:
        if any(alias in lower_text for alias in aliases):
            merchant = brand_name
            category_name = cat_label
            break

    # Fallback to header lines if no known brand matched
    if not merchant:
        skip_merchant_words = [
            "tax invoice", "receipt", "bill no", "cash memo", "welcome", "gstin", "gst no",
            "tel:", "phone", "ph:", "order #", "table #", "date:", "time:", "token",
            "duplicate", "original", "customer copy", "store copy", "retail invoice"
        ]
        for line in lines[:6]:
            low = line.lower()
            if any(w in low for w in skip_merchant_words):
                continue
            if re.search(r'\b\d{10}\b', line) or len(line) < 3:
                continue
            cleaned_m = re.sub(r'^[^a-zA-Z0-9]+|[^a-zA-Z0-9\s&\'.-]', '', line).strip()
            if len(cleaned_m) >= 3 and not cleaned_m.isdigit():
                merchant = cleaned_m
                break

    if not merchant and len(lines) > 0:
        merchant = re.sub(r'^[^a-zA-Z0-9]+', '', lines[0])[:40].strip() or "Store Receipt"

    # Match category from DB
    if category_name and categories:
        for c in categories:
            if c.name.lower() == category_name.lower():
                category_id = c.id
                break

    if not category_id:
        cat_res = categorize_expense(
            title=merchant or "Receipt Expense",
            merchant=merchant,
            categories=categories
        )
        category_id = cat_res.category_id
        category_name = cat_res.category_name

    # 2. Total Amount Extraction
    detected_amount = None

    # Priority A: Bottom summary line with items/qty (e.g. "Items: 26 Qty: 35 3044.60")
    for line in reversed(lines[-8:]):
        m_items = re.search(r'(?:items?|tuems?|qty|pieces?)[^\n\d]*\d+[^\n\d]*[\d\w\s)]*?(\d+[\d,]*\.\d{2})', line, re.IGNORECASE)
        if m_items:
            try:
                amt_val = Decimal(m_items.group(1).replace(',', ''))
                if 0 < amt_val < Decimal(10000000):
                    detected_amount = amt_val
                    break
            except Exception:
                pass

    # Priority B: Explicit Total keywords (Grand Total, Net Payable, Total Amount, etc.)
    if not detected_amount:
        total_patterns = [
            r'(?:grand\s*total|net\s*payable|net\s*amount|total\s*amount|total\s*due|bal\s*due|total\s*pay|final\s*total|amount\s*payable|amount\s*due|bill\s*amount|invoice\s*amount|total)\s*[:=-]?\s*(?:₹|rs\.?|inr|\$)?\s*(\d+[\d,]*\.\d{2})',
            r'(?:grand\s*total|net\s*payable|net\s*amount|total\s*amount|total\s*due|bal\s*due|total\s*pay|final\s*total|amount\s*payable|amount\s*due|bill\s*amount|invoice\s*amount|total)\s*[:=-]?\s*(?:₹|rs\.?|inr|\$)?\s*(\d+[\d,]*)'
        ]
        for line in reversed(lines):
            for pat in total_patterns:
                m = re.search(pat, line, re.IGNORECASE)
                if m:
                    val_str = m.group(1).replace(',', '')
                    try:
                        val = Decimal(val_str)
                        if 0 < val < Decimal(10000000):
                            detected_amount = val
                            break
                    except Exception:
                        pass
            if detected_amount:
                break

    # Priority C: Look at the bottom 6 lines for the final standalone summary decimal amount
    if not detected_amount:
        for line in reversed(lines[-6:]):
            decs = re.findall(r'\b(\d+[\d,]*\.\d{2})\b', line)
            if decs:
                try:
                    candidate = Decimal(decs[-1].replace(',', ''))
                    # Ensure candidate is reasonable and not an item quantity or small number
                    if candidate > 15:
                        detected_amount = candidate
                        break
                except Exception:
                    pass

    # 3. Tax Extraction (GST, VAT, Tax)
    tax_amount = None
    tax_match = re.search(r'(?:gst|cgst|sgst|vat|tax|sales\s*tax)\s*[:=-]?\s*(?:₹|rs\.?|inr|\$)?\s*(\d+(?:\.\d{1,2})?)', text, re.IGNORECASE)
    if tax_match:
        try:
            tax_amount = Decimal(tax_match.group(1))
        except Exception:
            pass

    # 4. Date Extraction
    receipt_date = None
    # Match DD/MM/YYYY even if concatenated with time digits like 17/10/202610
    d_match = re.search(r'\b(0[1-9]|[12]\d|3[01])[-/.](0[1-9]|1[0-2])[-/.](20\d{2})', text)
    if d_match:
        try:
            day, month, year = d_match.group(1), d_match.group(2), d_match.group(3)
            receipt_date = date(int(year), int(month), int(day))
        except Exception:
            pass

    # Match YYYY-MM-DD
    if not receipt_date:
        d1 = re.search(r'\b(20\d{2})[-/](0[1-9]|1[0-2])[-/](0[1-9]|[12]\d|3[01])', text)
        if d1:
            try:
                receipt_date = datetime.strptime(d1.group(0).replace('/', '-'), "%Y-%m-%d").date()
            except Exception:
                pass

    # Match DD Month YYYY
    if not receipt_date:
        d3 = re.search(r'\b(0[1-9]|[12]\d|3[01])\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,]+(20\d{2})', text, re.IGNORECASE)
        if d3:
            try:
                date_str = f"{d3.group(1)} {d3.group(2)[:3]} {d3.group(3)}"
                receipt_date = datetime.strptime(date_str, "%d %b %Y").date()
            except Exception:
                pass

    if not receipt_date:
        receipt_date = date.today()

    # 5. Extract Detected Line Items
    items: List[ReceiptItem] = []
    for line in lines[8:-4]:  # Skip header and footer lines
        item_match = re.search(r'([A-Za-z][A-Za-z0-9\s\-]{3,30}?)\s+(?:(?:\d+(?:\.\d+)?\s+)?(\d+(?:\.\d{2})?))$', line)
        if item_match:
            i_name = item_match.group(1).strip()
            # Clean common artifacts
            i_name = re.sub(r'^[0-9\s]+', '', i_name).strip()
            if len(i_name) >= 3 and not any(w in i_name.lower() for w in ["cgst", "sgst", "total", "subtotal", "particulars"]):
                try:
                    i_amt = Decimal(item_match.group(2))
                    items.append(ReceiptItem(name=i_name, amount=i_amt, quantity=1))
                except Exception:
                    pass

    title = f"{merchant} Receipt"

    return ReceiptScanResult(
        merchant=merchant,
        title=title,
        amount=detected_amount,
        currency="INR",
        date=receipt_date,
        category_id=category_id,
        category_name=category_name,
        tax_amount=tax_amount,
        items=items[:10],
        confidence=0.92 if (merchant and detected_amount) else 0.70,
        raw_text=text[:1000],
        engine_used="TESSERACT_OCR"
    )



async def scan_receipt_with_gemini(
    image_bytes: bytes,
    mime_type: str,
    categories: List[ExpenseCategory]
) -> Optional[ReceiptScanResult]:
    """
    Calls Gemini 1.5 Flash Vision API to extract structured fields from receipt image.
    Returns ReceiptScanResult if successful, or None if API key is missing or call fails.
    """
    if not settings.GEMINI_API_KEY:
        return None

    try:
        b64_img = base64.b64encode(image_bytes).decode("utf-8")
        cat_names = [c.name for c in categories] if categories else list(CATEGORY_KEYWORDS.keys())
        cat_str = ", ".join(cat_names)

        prompt = f"""You are an expert receipt and invoice parser.
Analyze this receipt image carefully.
Extract the following details as valid JSON:
- "merchant": store, vendor or merchant name (string)
- "amount": total final payable amount (number or float, without currency symbol)
- "currency": currency code like INR, USD, EUR (default to INR if symbol is ₹ or Rs)
- "date": date of receipt formatted as YYYY-MM-DD
- "tax_amount": total tax/GST if present (number, or null)
- "category": choose the single best matching category from this list: [{cat_str}]
- "items": array of items, each with "name", "amount", "quantity"

Return ONLY raw JSON, without markdown backticks or commentary."""

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
        payload = {
            "contents": [{
                "parts": [
                    {
                        "inline_data": {
                            "mime_type": mime_type or "image/jpeg",
                            "data": b64_img
                        }
                    },
                    {
                        "text": prompt
                    }
                ]
            }],
            "generationConfig": {
                "temperature": 0.1,
                "response_mime_type": "application/json"
            }
        }

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                text_content = data["candidates"][0]["content"]["parts"][0]["text"]
                clean_json = re.sub(r'^```json\s*|\s*```$', '', text_content.strip(), flags=re.MULTILINE)
                parsed = json.loads(clean_json)

                cat_name = parsed.get("category")
                cat_id = None
                if cat_name and categories:
                    for c in categories:
                        if c.name.lower() == cat_name.lower():
                            cat_id = c.id
                            break
                    if not cat_id and categories:
                        cat_id = categories[0].id
                        cat_name = categories[0].name

                d_obj = None
                if parsed.get("date"):
                    try:
                        d_obj = datetime.strptime(parsed["date"], "%Y-%m-%d").date()
                    except Exception:
                        pass
                if not d_obj:
                    d_obj = date.today()

                items = []
                for it in parsed.get("items", []):
                    it_amt = None
                    if it.get("amount") is not None:
                        try:
                            it_amt = Decimal(str(it["amount"]))
                        except Exception:
                            pass
                    items.append(ReceiptItem(
                        name=it.get("name", "Item"),
                        amount=it_amt,
                        quantity=it.get("quantity", 1)
                    ))

                amt = None
                if parsed.get("amount") is not None:
                    try:
                        amt = Decimal(str(parsed["amount"]))
                    except Exception:
                        pass

                tax_amt = None
                if parsed.get("tax_amount") is not None:
                    try:
                        tax_amt = Decimal(str(parsed["tax_amount"]))
                    except Exception:
                        pass

                merchant = parsed.get("merchant") or "Scanned Store"
                return ReceiptScanResult(
                    merchant=merchant,
                    title=f"{merchant} Receipt",
                    amount=amt,
                    currency=parsed.get("currency", "INR"),
                    date=d_obj,
                    category_id=cat_id,
                    category_name=cat_name,
                    tax_amount=tax_amt,
                    items=items,
                    confidence=0.98,
                    raw_text=clean_json[:1000],
                    engine_used="GEMINI_VISION"
                )
    except Exception as e:
        print(f"Gemini vision call failed: {e}")
        return None

    return None

