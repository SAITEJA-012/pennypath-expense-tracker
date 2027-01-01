import os
import uuid
import csv
import io
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import or_, desc, func
from app.config import settings
from app.database import get_db
from app.models.user import User
from app.models.group import Group, GroupMember
from app.models.trip import Trip, TripParticipant
from app.models.expense import Expense, ExpenseCategory, ExpenseSplit
from app.models.activity import ActivityLog
from app.models.notification import Notification
from app.schemas.expense import (
    ExpenseCreate, ExpenseUpdate, ExpenseOut,
    ExpenseCategoryCreate, ExpenseCategoryOut
)
from app.services.auth import get_current_user
from app.services.split_engine import calculate_splits

router = APIRouter(prefix="/expenses", tags=["Expenses"])

# Categories
@router.get("/categories", response_model=List[ExpenseCategoryOut])
def get_categories(
    group_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if group_id is not None:
        is_member = db.query(GroupMember).filter(
            GroupMember.group_id == group_id,
            GroupMember.user_id == current_user.id
        ).first()
        if not is_member:
            raise HTTPException(status_code=403, detail="Not authorized to view categories for this group")
        categories = db.query(ExpenseCategory).filter(
            or_(ExpenseCategory.is_default == True, ExpenseCategory.group_id == group_id)
        ).order_by(ExpenseCategory.is_default.desc(), ExpenseCategory.id.asc()).all()
    else:
        categories = db.query(ExpenseCategory).filter(
            or_(
                ExpenseCategory.is_default == True,
                (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
            )
        ).order_by(ExpenseCategory.is_default.desc(), ExpenseCategory.id.asc()).all()
    return [ExpenseCategoryOut.model_validate(c) for c in categories]

@router.post("/categories", response_model=ExpenseCategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(cat_in: ExpenseCategoryCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    clean_name = (cat_in.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Category name cannot be empty")

    target_group_id = cat_in.group_id
    if target_group_id is not None:
        is_member = db.query(GroupMember).filter(
            GroupMember.group_id == target_group_id,
            GroupMember.user_id == current_user.id
        ).first()
        if not is_member:
            raise HTTPException(status_code=403, detail="Not authorized to create categories in this group")
        existing = db.query(ExpenseCategory).filter(
            func.lower(ExpenseCategory.name) == clean_name.lower(),
            or_(ExpenseCategory.is_default == True, ExpenseCategory.group_id == target_group_id)
        ).first()
        if existing:
            return ExpenseCategoryOut.model_validate(existing)
    else:
        existing = db.query(ExpenseCategory).filter(
            func.lower(ExpenseCategory.name) == clean_name.lower(),
            or_(
                ExpenseCategory.is_default == True,
                (ExpenseCategory.created_by_id == current_user.id) & (ExpenseCategory.group_id.is_(None))
            )
        ).first()
        if existing:
            return ExpenseCategoryOut.model_validate(existing)

    cat = ExpenseCategory(
        name=clean_name,
        icon=cat_in.icon or "receipt",
        color=cat_in.color or "#10b981",
        is_default=False,
        created_by_id=current_user.id,
        group_id=target_group_id
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return ExpenseCategoryOut.model_validate(cat)

# Expense CRUD
@router.get("", response_model=List[ExpenseOut])
def list_expenses(
    group_id: Optional[int] = None,
    trip_id: Optional[int] = None,
    category_id: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
    personal_only: bool = False,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=2000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Expense)

    if personal_only:
        # Expenses created or paid by user that are not part of any group/trip
        query = query.filter(
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None),
            or_(Expense.payer_id == current_user.id, Expense.creator_id == current_user.id)
        )
    elif group_id:
        # Verify user is member of group
        is_member = db.query(GroupMember).filter(
            GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
        ).first()
        if not is_member:
            raise HTTPException(status_code=403, detail="Not authorized to view expenses in this group")
        query = query.filter(Expense.group_id == group_id)
    elif trip_id:
        # Verify user is participant in trip
        is_part = db.query(TripParticipant).filter(
            TripParticipant.trip_id == trip_id, TripParticipant.user_id == current_user.id
        ).first()
        if not is_part:
            raise HTTPException(status_code=403, detail="Not authorized to view expenses in this trip")
        query = query.filter(Expense.trip_id == trip_id)
    else:
        # Return all expenses where user is payer, creator, or a split participant
        subq_split = db.query(ExpenseSplit.expense_id).filter(ExpenseSplit.user_id == current_user.id)
        query = query.filter(
            or_(
                Expense.payer_id == current_user.id,
                Expense.creator_id == current_user.id,
                Expense.id.in_(subq_split)
            )
        )

    if category_id:
        query = query.filter(Expense.category_id == category_id)

    if start_date:
        try:
            dt_start = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
            query = query.filter(Expense.date >= dt_start)
        except ValueError:
            pass

    if end_date:
        try:
            dt_end = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
            query = query.filter(Expense.date <= dt_end)
        except ValueError:
            pass

    if search:
        query = query.filter(
            or_(Expense.title.ilike(f"%{search}%"), Expense.merchant.ilike(f"%{search}%"))
        )

    expenses = (
        query.options(
            joinedload(Expense.category),
            joinedload(Expense.payer),
            joinedload(Expense.creator),
            selectinload(Expense.splits),
        )
        .order_by(desc(Expense.date), desc(Expense.id))
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [ExpenseOut.model_validate(e) for e in expenses]

@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(
    exp_in: ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    payer_id = exp_in.payer_id or current_user.id

    # If shared expense (group or trip), verify memberships
    group_obj = None
    trip_obj = None
    if exp_in.group_id:
        group_obj = db.query(Group).filter(Group.id == exp_in.group_id).first()
        if not group_obj:
            raise HTTPException(status_code=404, detail="Group not found")
        # Verify current user is member
        member = db.query(GroupMember).filter(
            GroupMember.group_id == exp_in.group_id, GroupMember.user_id == current_user.id
        ).first()
        if not member:
            raise HTTPException(status_code=403, detail="You are not a member of this group")

    if exp_in.trip_id:
        trip_obj = db.query(Trip).filter(Trip.id == exp_in.trip_id).first()
        if not trip_obj:
            raise HTTPException(status_code=404, detail="Trip not found")

    # Verify category scope matches personal or group context
    cat_obj = db.query(ExpenseCategory).filter(ExpenseCategory.id == exp_in.category_id).first()
    if not cat_obj:
        raise HTTPException(status_code=404, detail="Category not found")
    if not cat_obj.is_default:
        if cat_obj.group_id is not None and exp_in.group_id != cat_obj.group_id:
            raise HTTPException(status_code=403, detail="This category can only be used inside its group")
        if cat_obj.group_id is None and cat_obj.created_by_id != current_user.id:
            raise HTTPException(status_code=403, detail="You do not have access to this personal category")

    # Determine splits
    splits_data = []
    if exp_in.group_id or exp_in.trip_id or exp_in.splits:
        split_method = exp_in.split_method or "EQUAL"
        if not exp_in.splits:
            # Auto-split equally among all group or trip members
            if exp_in.group_id:
                member_ids = [m.user_id for m in db.query(GroupMember).filter(GroupMember.group_id == exp_in.group_id).all()]
            else:
                member_ids = [t.user_id for t in db.query(TripParticipant).filter(TripParticipant.trip_id == exp_in.trip_id).all()]
            splits_data = calculate_splits(exp_in.amount, "EQUAL", member_ids)
        else:
            participants = [s.user_id for s in exp_in.splits]
            splits_data = calculate_splits(exp_in.amount, split_method, participants, exp_in.splits)
    else:
        # Personal expense: single split allocated 100% to payer
        splits_data = [{
            "user_id": payer_id,
            "split_value": Decimal("1.00"),
            "allocated_amount": exp_in.amount
        }]

    # Create expense record
    expense = Expense(
        title=exp_in.title,
        amount=exp_in.amount,
        currency=exp_in.currency or "INR",
        date=exp_in.date or datetime.now(timezone.utc),
        category_id=exp_in.category_id,
        payer_id=payer_id,
        creator_id=current_user.id,
        group_id=exp_in.group_id,
        trip_id=exp_in.trip_id,
        split_method=exp_in.split_method or "EQUAL",
        merchant=exp_in.merchant,
        notes=exp_in.notes,
        receipt_url=exp_in.receipt_url
    )
    db.add(expense)
    db.flush()

    # Create split records
    for s in splits_data:
        split_obj = ExpenseSplit(
            expense_id=expense.id,
            user_id=s["user_id"],
            allocated_amount=s["allocated_amount"],
            split_value=s.get("split_value", Decimal("0.00")),
            is_settled=False
        )
        db.add(split_obj)

    # Activity log and notifications for shared expenses
    if exp_in.group_id:
        log = ActivityLog(
            user_id=current_user.id,
            group_id=exp_in.group_id,
            action="CREATE_EXPENSE",
            details=f"Added expense '{expense.title}' for ₹{expense.amount:,.2f}"
        )
        db.add(log)

        # Notify other members
        for s in splits_data:
            if s["user_id"] != current_user.id:
                notif = Notification(
                    user_id=s["user_id"],
                    title=f"New shared expense in {group_obj.name}",
                    message=f"{current_user.full_name} added '{expense.title}' (your share: ₹{s['allocated_amount']:,.2f})",
                    type="EXPENSE",
                    link=f"/groups/{exp_in.group_id}"
                )
                db.add(notif)

    db.commit()
    db.refresh(expense)
    return ExpenseOut.model_validate(expense)

@router.get("/{expense_id}", response_model=ExpenseOut)
def get_expense(expense_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    return ExpenseOut.model_validate(expense)

@router.put("/{expense_id}", response_model=ExpenseOut)
def update_expense(
    expense_id: int,
    exp_in: ExpenseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    if expense.creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the user who entered this bill can edit it")

    if exp_in.title is not None:
        expense.title = exp_in.title
    if exp_in.category_id is not None:
        expense.category_id = exp_in.category_id
    if exp_in.merchant is not None:
        expense.merchant = exp_in.merchant
    if exp_in.notes is not None:
        expense.notes = exp_in.notes
    if exp_in.receipt_url is not None:
        expense.receipt_url = exp_in.receipt_url
    if exp_in.date is not None:
        expense.date = exp_in.date
    if exp_in.payer_id is not None:
        expense.payer_id = exp_in.payer_id

    amount_changed = (exp_in.amount is not None and exp_in.amount != expense.amount)
    if exp_in.amount is not None:
        expense.amount = exp_in.amount
    if exp_in.split_method is not None:
        expense.split_method = exp_in.split_method

    # If amount or splits updated, re-calculate splits
    if amount_changed or exp_in.splits is not None:
        db.query(ExpenseSplit).filter(ExpenseSplit.expense_id == expense.id).delete()
        
        splits_input = exp_in.splits
        if not splits_input and (expense.group_id or expense.trip_id):
            if expense.group_id:
                member_ids = [m.user_id for m in db.query(GroupMember).filter(GroupMember.group_id == expense.group_id).all()]
            else:
                member_ids = [t.user_id for t in db.query(TripParticipant).filter(TripParticipant.trip_id == expense.trip_id).all()]
            splits_data = calculate_splits(expense.amount, expense.split_method, member_ids)
        elif splits_input:
            participants = [s.user_id for s in splits_input]
            splits_data = calculate_splits(expense.amount, expense.split_method, participants, splits_input)
        else:
            splits_data = [{
                "user_id": expense.payer_id,
                "split_value": Decimal("1.00"),
                "allocated_amount": expense.amount
            }]

        for s in splits_data:
            split_obj = ExpenseSplit(
                expense_id=expense.id,
                user_id=s["user_id"],
                allocated_amount=s["allocated_amount"],
                split_value=s.get("split_value", Decimal("0.00")),
                is_settled=False
            )
            db.add(split_obj)

    db.commit()
    db.refresh(expense)
    return ExpenseOut.model_validate(expense)

@router.delete("/{expense_id}", status_code=status.HTTP_200_OK)
def delete_expense(expense_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    if expense.creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the user who entered this bill can delete it")

    if expense.group_id:
        log = ActivityLog(
            user_id=current_user.id,
            group_id=expense.group_id,
            action="DELETE_EXPENSE",
            details=f"Deleted expense '{expense.title}'"
        )
        db.add(log)

    db.delete(expense)
    db.commit()
    return {"message": "Expense deleted successfully"}

# Receipt Upload
@router.post("/upload-receipt")
async def upload_receipt(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    # Validate extension
    allowed = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP and PDF files are supported")

    filename = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(settings.UPLOAD_DIR, filename)

    contents = await file.read()
    with open(file_path, "wb") as f:
        f.write(contents)

    receipt_url = f"/api/uploads/{filename}"
    return {"receipt_url": receipt_url, "filename": filename}

# CSV Export
@router.get("/export/csv")
def export_expenses_csv(
    group_id: Optional[int] = None,
    trip_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Expense)
    if group_id:
        query = query.filter(Expense.group_id == group_id)
    elif trip_id:
        query = query.filter(Expense.trip_id == trip_id)
    else:
        query = query.filter(
            Expense.group_id.is_(None),
            Expense.trip_id.is_(None),
            Expense.payer_id == current_user.id
        )

    expenses = query.order_by(desc(Expense.date)).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Title", "Amount", "Currency", "Date", "Category", "Payer", "Merchant", "Split Method", "Notes"])

    for e in expenses:
        writer.writerow([
            e.id,
            e.title,
            float(e.amount),
            e.currency,
            e.date.strftime("%d/%m/%Y %H:%M"),
            e.category.name if e.category else "",
            e.payer.full_name if e.payer else "",
            e.merchant or "",
            e.split_method,
            e.notes or ""
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=expenses_{datetime.now().strftime('%d-%m-%Y')}.csv"}
    )
