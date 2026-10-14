from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field
from typing import Optional
from app.schemas.expense import ExpenseCategoryOut

class BudgetBase(BaseModel):
    category_id: Optional[int] = None  # None for overall monthly budget
    month_year: str = Field(..., pattern=r"^\d{4}-\d{2}$")  # YYYY-MM
    amount_limit: Decimal = Field(..., gt=0)
    alert_threshold: Optional[int] = 80

class BudgetCreate(BudgetBase):
    pass

class BudgetUpdate(BaseModel):
    amount_limit: Optional[Decimal] = None
    alert_threshold: Optional[int] = None

class BudgetOut(BudgetBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime
    category: Optional[ExpenseCategoryOut] = None
    spent_amount: Optional[Decimal] = Decimal("0.00")
    remaining_amount: Optional[Decimal] = Decimal("0.00")
    spent_percentage: Optional[float] = 0.0

    model_config = {"from_attributes": True}
