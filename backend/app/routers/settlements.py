import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc
from app.config import settings
from app.database import get_db
from app.models.user import User
from app.models.settlement import Settlement
from app.models.activity import ActivityLog
from app.models.notification import Notification
from app.schemas.settlement import SettlementCreate, SettlementOut
from app.services.auth import get_current_user

router = APIRouter(prefix="/settlements", tags=["Settlements"])

@router.post("/upload-proof")
async def upload_settlement_proof(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    allowed = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP and PDF files are supported")

    filename = f"settle_{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(settings.UPLOAD_DIR, filename)

    contents = await file.read()
    with open(file_path, "wb") as f:
        f.write(contents)

    proof_image_url = f"/api/uploads/{filename}"
    return {"proof_image_url": proof_image_url, "filename": filename}

@router.post("", response_model=SettlementOut, status_code=status.HTTP_201_CREATED)
def record_settlement(
    data: SettlementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    payer = db.query(User).filter(User.id == data.payer_id).first()
    payee = db.query(User).filter(User.id == data.payee_id).first()
    if not payer or not payee:
        raise HTTPException(status_code=404, detail="Payer or Payee user not found")

    if data.payer_id == data.payee_id:
        raise HTTPException(status_code=400, detail="Cannot record settlement between the same user")

    if current_user.id not in (data.payer_id, data.payee_id):
        raise HTTPException(status_code=403, detail="You can only record settlements involving yourself")

    settlement = Settlement(
        group_id=data.group_id,
        trip_id=data.trip_id,
        payer_id=data.payer_id,
        payee_id=data.payee_id,
        amount=data.amount,
        currency=data.currency or "INR",
        status=data.status or "COMPLETED",
        payment_method=data.payment_method or "UPI / Cash / Transfer",
        proof_note=data.proof_note,
        proof_image_url=data.proof_image_url,
        settled_at=datetime.now(timezone.utc)
    )
    db.add(settlement)
    db.flush()

    # Activity log
    if data.group_id:
        log = ActivityLog(
            user_id=current_user.id,
            group_id=data.group_id,
            action="SETTLEMENT",
            details=f"{payer.full_name} paid ₹{data.amount:,.2f} to {payee.full_name}"
        )
        db.add(log)

    # Notify payee
    target_user_id = data.payee_id if current_user.id == data.payer_id else data.payer_id
    notif = Notification(
        user_id=target_user_id,
        title="Settlement Recorded",
        message=f"{current_user.full_name} recorded a payment of ₹{data.amount:,.2f}",
        type="SETTLEMENT",
        link=f"/groups/{data.group_id}" if data.group_id else "/settlements"
    )
    db.add(notif)

    db.commit()
    db.refresh(settlement)
    return SettlementOut.model_validate(settlement)

@router.patch("/{settlement_id}/status", response_model=SettlementOut)
def update_settlement_status(
    settlement_id: int,
    new_status: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    settlement = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not settlement:
        raise HTTPException(status_code=404, detail="Settlement not found")

    if current_user.id not in (settlement.payer_id, settlement.payee_id):
        raise HTTPException(status_code=403, detail="Not authorized to update this settlement")

    settlement.status = new_status
    if new_status == "COMPLETED" and not settlement.settled_at:
        settlement.settled_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(settlement)
    return SettlementOut.model_validate(settlement)

@router.get("/history", response_model=List[SettlementOut])
def get_settlement_history(
    group_id: Optional[int] = None,
    trip_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Settlement).filter(
        or_(Settlement.payer_id == current_user.id, Settlement.payee_id == current_user.id)
    )
    if group_id:
        query = query.filter(Settlement.group_id == group_id)
    elif trip_id:
        query = query.filter(Settlement.trip_id == trip_id)

    settlements = query.order_by(desc(Settlement.settled_at), desc(Settlement.id)).all()
    return [SettlementOut.model_validate(s) for s in settlements]
