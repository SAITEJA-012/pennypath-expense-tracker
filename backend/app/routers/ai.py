from datetime import date
from fastapi import APIRouter, Depends, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.database import get_db
from app.models.user import User
from app.models.expense import ExpenseCategory
from app.models.group import Group, GroupMember
from app.schemas.ai import (
    NaturalLanguageParseRequest,
    NaturalLanguageParseResult,
    CategorizeRequest,
    CategorizeResult,
    SpendingInsightsResponse,
    DuplicateCheckRequest,
    DuplicateCheckResult,
    ReceiptScanResult,
    ReceiptTextParseRequest
)
from app.services.auth import get_current_user
from app.services.ai_engine import (
    parse_natural_language_expense,
    categorize_expense,
    check_duplicate_expense,
    generate_spending_insights,
    parse_receipt_text,
    scan_receipt_with_gemini
)

router = APIRouter(prefix="/ai", tags=["AI & Smart Features"])

@router.post("/parse", response_model=NaturalLanguageParseResult)
def parse_expense_text(
    req: NaturalLanguageParseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(
            ExpenseCategory.is_default == True,
            (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
        )
    ).all()
    user_groups = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == current_user.id)
        .all()
    )
    return parse_natural_language_expense(req.text, categories, user_groups)

@router.post("/categorize", response_model=CategorizeResult)
def categorize(
    req: CategorizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(
            ExpenseCategory.is_default == True,
            (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
        )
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

@router.post("/parse-receipt-text", response_model=ReceiptScanResult)
def parse_receipt_text_route(
    req: ReceiptTextParseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(
            ExpenseCategory.is_default == True,
            (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
        )
    ).all()
    return parse_receipt_text(req.text, categories)

@router.post("/scan-receipt", response_model=ReceiptScanResult)
async def scan_receipt_route(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = db.query(ExpenseCategory).filter(
        or_(
            ExpenseCategory.is_default == True,
            (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
        )
    ).all()

    image_bytes = await file.read()
    gemini_res = await scan_receipt_with_gemini(image_bytes, file.content_type, categories)
    if gemini_res:
        return gemini_res

    return ReceiptScanResult(
        title="Scanned Receipt",
        currency="INR",
        date=date.today(),
        category_id=categories[0].id if categories else None,
        category_name=categories[0].name if categories else "General",
        confidence=0.7,
        engine_used="CLIENT_OCR_REQUIRED"
    )

