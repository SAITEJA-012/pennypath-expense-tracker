from datetime import datetime
from pydantic import BaseModel, EmailStr
from typing import Optional, List
from app.schemas.user import UserOut

class GroupBase(BaseModel):
    name: str
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    group_type: Optional[str] = "ROOM"  # ROOM, TRIP, GENERAL
    target_members: Optional[int] = 3

class GroupCreate(GroupBase):
    pass

class GroupUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    group_type: Optional[str] = None
    target_members: Optional[int] = None

class GroupMemberOut(BaseModel):
    id: int
    group_id: int
    user_id: int
    role: str
    joined_at: datetime
    user: UserOut

    model_config = {"from_attributes": True}

class GroupOut(GroupBase):
    id: int
    created_by_id: Optional[int] = None
    invite_code: str
    created_at: datetime
    updated_at: datetime
    creator: Optional[UserOut] = None
    members: List[GroupMemberOut] = []

    model_config = {"from_attributes": True}

class GroupInviteRequest(BaseModel):
    email: EmailStr

class JoinGroupRequest(BaseModel):
    invite_code: str
