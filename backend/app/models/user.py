from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.orm import relationship
from app.database import Base

def utc_now():
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    avatar_url = Column(String(500), nullable=True)
    currency_code = Column(String(10), default="INR")
    reset_token = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    # Relationships
    group_memberships = relationship("GroupMember", back_populates="user", cascade="all, delete-orphan")
    created_groups = relationship("Group", back_populates="creator")
    created_expenses = relationship("Expense", foreign_keys="Expense.creator_id", back_populates="creator")
    paid_expenses = relationship("Expense", foreign_keys="Expense.payer_id", back_populates="payer")
    splits = relationship("ExpenseSplit", back_populates="user", cascade="all, delete-orphan")
    paid_settlements = relationship("Settlement", foreign_keys="Settlement.payer_id", back_populates="payer")
    received_settlements = relationship("Settlement", foreign_keys="Settlement.payee_id", back_populates="payee")
    budgets = relationship("Budget", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
