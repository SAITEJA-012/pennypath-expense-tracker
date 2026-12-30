from datetime import datetime
from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional


def _normalize_optional_email(value):
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip().lower()
        return cleaned if cleaned else None
    return value


class UserBase(BaseModel):
    email: Optional[EmailStr] = None
    username: str
    full_name: str
    currency_code: Optional[str] = "INR"

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return _normalize_optional_email(value)


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    currency_code: Optional[str] = None
    avatar_url: Optional[str] = None
    password: Optional[str] = None

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return _normalize_optional_email(value)

class UserOut(UserBase):
    id: int
    is_active: bool
    avatar_url: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut

class TokenPayload(BaseModel):
    sub: Optional[str] = None
