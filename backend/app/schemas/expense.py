from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field
from typing import Optional, List
from app.schemas.user import UserOut

class ExpenseCategoryBase(BaseModel):
    name: str
    icon: Optional[str] = "receipt"
    color: Optional[str] = "#0d9488"
    is_default: Optional[bool] = False
    group_id: Optional[int] = None

class ExpenseCategoryCreate(ExpenseCategoryBase):
    pass

class ExpenseCategoryOut(ExpenseCategoryBase):
    id: int
    created_by_id: Optional[int] = None
    group_id: Optional[int] = None

    model_config = {"from_attributes": True}

class ExpenseSplitItem(BaseModel):
    user_id: int
    split_value: Optional[Decimal] = Decimal("0.00")  # percent, share units, or exact
    allocated_amount: Optional[Decimal] = None

class ExpenseSplitOut(BaseModel):
    id: int
    user_id: int
    allocated_amount: Decimal
    split_value: Decimal
    is_settled: bool
    user: Optional[UserOut] = None

    model_config = {"from_attributes": True}

class ExpenseBase(BaseModel):
    title: str
    amount: Decimal = Field(..., gt=0)
    currency: Optional[str] = "INR"
    date: Optional[datetime] = None
    category_id: int
    payer_id: Optional[int] = None  # If personal expense, defaults to current user
    group_id: Optional[int] = None
    trip_id: Optional[int] = None
    split_method: Optional[str] = "EQUAL"  # EQUAL, EXACT, PERCENT, SHARES
    merchant: Optional[str] = None
    notes: Optional[str] = None
    receipt_url: Optional[str] = None

class ExpenseCreate(ExpenseBase):
    splits: Optional[List[ExpenseSplitItem]] = []

class ExpenseUpdate(BaseModel):
    title: Optional[str] = None
    amount: Optional[Decimal] = None
    currency: Optional[str] = None
    date: Optional[datetime] = None
    category_id: Optional[int] = None
    payer_id: Optional[int] = None
    split_method: Optional[str] = None
    merchant: Optional[str] = None
    notes: Optional[str] = None
    receipt_url: Optional[str] = None
    splits: Optional[List[ExpenseSplitItem]] = None

class ExpenseOut(ExpenseBase):
    id: int
    creator_id: int
    created_at: datetime
    updated_at: datetime
    category: Optional[ExpenseCategoryOut] = None
    payer: Optional[UserOut] = None
    creator: Optional[UserOut] = None
    splits: List[ExpenseSplitOut] = []

    model_config = {"from_attributes": True}
