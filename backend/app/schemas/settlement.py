from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field
from typing import Optional, List
from app.schemas.user import UserOut

class SettlementCreate(BaseModel):
    group_id: Optional[int] = None
    trip_id: Optional[int] = None
    payer_id: int
    payee_id: int
    amount: Decimal = Field(..., gt=0)
    currency: Optional[str] = "INR"
    payment_method: Optional[str] = "UPI / Cash / Transfer"
    proof_note: Optional[str] = None
    proof_image_url: Optional[str] = None
    status: Optional[str] = "COMPLETED"

class SettlementOut(BaseModel):
    id: int
    group_id: Optional[int] = None
    trip_id: Optional[int] = None
    payer_id: int
    payee_id: int
    amount: Decimal
    currency: str
    status: str
    payment_method: Optional[str] = None
    proof_note: Optional[str] = None
    proof_image_url: Optional[str] = None
    settled_at: datetime
    created_at: datetime
    payer: Optional[UserOut] = None
    payee: Optional[UserOut] = None

    model_config = {"from_attributes": True}

class MemberBalance(BaseModel):
    user_id: int
    full_name: str
    username: str
    email: Optional[str] = None
    avatar_url: Optional[str] = None
    total_paid: Decimal
    total_allocated: Decimal
    net_balance: Decimal  # Positive means owed money, negative means owes money

class SuggestedTransfer(BaseModel):
    payer_id: int
    payer_name: str
    payee_id: int
    payee_name: str
    amount: Decimal

class GroupBalanceSummary(BaseModel):
    total_spending: Decimal
    member_balances: List[MemberBalance]
    suggested_transfers: List[SuggestedTransfer]
    pending_settlements: List[SettlementOut] = []
