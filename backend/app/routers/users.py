from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.user import User
from app.schemas.user import UserOut, UserUpdate
from app.services.auth import get_current_user, get_password_hash
from app.services.email import send_welcome_email

router = APIRouter(prefix="/users", tags=["Users"])

@router.get("/search", response_model=List[UserOut])
def search_users(
    q: str = Query(..., min_length=2),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    users = db.query(User).filter(
        (User.email.ilike(f"%{q}%")) | (User.username.ilike(f"%{q}%")) | (User.full_name.ilike(f"%{q}%"))
    ).limit(10).all()
    return [UserOut.model_validate(u) for u in users]

@router.put("/profile", response_model=UserOut)
def update_profile(
    user_in: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    previous_email = current_user.email
    if user_in.full_name:
        current_user.full_name = user_in.full_name
    if "email" in user_in.model_fields_set:
        if user_in.email:
            existing = db.query(User).filter(
                User.email == user_in.email,
                User.id != current_user.id
            ).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="An account with this email already exists"
                )
        current_user.email = user_in.email
    if user_in.currency_code:
        current_user.currency_code = user_in.currency_code
    if user_in.avatar_url is not None:
        current_user.avatar_url = user_in.avatar_url
    if user_in.password:
        current_user.hashed_password = get_password_hash(user_in.password)

    db.commit()
    db.refresh(current_user)
    if not previous_email and current_user.email:
        send_welcome_email(current_user.email, current_user.full_name)
    return UserOut.model_validate(current_user)

@router.get("/{user_id}", response_model=UserOut)
def get_user_profile(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserOut.model_validate(user)
