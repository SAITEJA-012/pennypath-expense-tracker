from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.database import get_db
from app.models.user import User
from app.models.expense import ExpenseCategory
from app.schemas.ai import (
    NaturalLanguageParseRequest,
    NaturalLanguageParseResult,
    CategorizeRequest,
    CategorizeResult,
    SpendingInsightsResponse,
    DuplicateCheckRequest,
    DuplicateCheckResult
)
from app.services.auth import get_current_user
from app.services.ai_engine import (
    parse_natural_language_expense,
    categorize_expense,
    check_duplicate_expense,
    generate_spending_insights
)

router = APIRouter(prefix="/ai", tags=["AI & Smart Features"])

@router.post("/parse", response_model=NaturalLanguageParseResult)
def parse_expense_text(
    req: NaturalLanguageParseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(ExpenseCategory.is_default == True, ExpenseCategory.created_by_id == current_user.id)
    ).all()
    return parse_natural_language_expense(req.text, categories)

@router.post("/categorize", response_model=CategorizeResult)
def categorize(
    req: CategorizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(ExpenseCategory.is_default == True, ExpenseCategory.created_by_id == current_user.id)
    ).all()
    return categorize_expense(req.title, req.merchant, categories)

@router.get("/insights", response_model=SpendingInsightsResponse)
def get_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return generate_spending_insights(db, current_user.id)

@router.post("/check-duplicate", response_model=DuplicateCheckResult)
def check_duplicate(
    req: DuplicateCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return check_duplicate_expense(
        db,
        user_id=current_user.id,
        title=req.title,
        amount=req.amount,
        expense_date=req.date,
        merchant=req.merchant
    )
