from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Numeric, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.database import Base

def utc_now():
    return datetime.now(timezone.utc)

class Settlement(Base):
    __tablename__ = "settlements"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id", ondelete="CASCADE"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="CASCADE"), nullable=True)
    payer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    payee_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(10), default="INR")
    status = Column(String(50), default="COMPLETED")  # PENDING, COMPLETED, REJECTED
    payment_method = Column(String(100), default="UPI / Cash / Bank Transfer")
    proof_note = Column(Text, nullable=True)
    proof_image_url = Column(String(500), nullable=True)
    settled_at = Column(DateTime(timezone=True), default=utc_now)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    # Relationships
    group = relationship("Group", back_populates="settlements")
    trip = relationship("Trip", back_populates="settlements")
    payer = relationship("User", foreign_keys=[payer_id], back_populates="paid_settlements")
    payee = relationship("User", foreign_keys=[payee_id], back_populates="received_settlements")
