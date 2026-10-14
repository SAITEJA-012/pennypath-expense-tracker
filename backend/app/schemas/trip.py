from datetime import datetime, date
from decimal import Decimal
from pydantic import BaseModel
from typing import Optional, List
from app.schemas.user import UserOut

class TripBase(BaseModel):
    name: str
    destination: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[Decimal] = Decimal("0.00")
    currency: Optional[str] = "INR"
    group_id: Optional[int] = None

class TripCreate(TripBase):
    participant_ids: Optional[List[int]] = []

class TripUpdate(BaseModel):
    name: Optional[str] = None
    destination: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[Decimal] = None
    currency: Optional[str] = None

class TripParticipantOut(BaseModel):
    id: int
    trip_id: int
    user_id: int
    joined_at: datetime
    user: UserOut

    model_config = {"from_attributes": True}

class TripOut(TripBase):
    id: int
    created_by_id: Optional[int] = None
    created_at: datetime
    creator: Optional[UserOut] = None
    participants: List[TripParticipantOut] = []

    model_config = {"from_attributes": True}
