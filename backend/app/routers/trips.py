from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List
from app.database import get_db
from app.models.user import User
from app.models.trip import Trip, TripParticipant
from app.models.activity import ActivityLog
from app.schemas.trip import TripCreate, TripUpdate, TripOut, TripParticipantOut
from app.schemas.settlement import GroupBalanceSummary
from app.services.auth import get_current_user
from app.services.settlement_engine import compute_balances_and_settlements

router = APIRouter(prefix="/trips", tags=["Trips"])

@router.get("", response_model=List[TripOut])
def get_user_trips(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    participations = db.query(TripParticipant).filter(TripParticipant.user_id == current_user.id).all()
    trip_ids = [p.trip_id for p in participations]
    trips = db.query(Trip).filter(Trip.id.in_(trip_ids)).order_by(desc(Trip.start_date), desc(Trip.created_at)).all()
    return [TripOut.model_validate(t) for t in trips]

@router.post("", response_model=TripOut, status_code=status.HTTP_201_CREATED)
def create_trip(trip_in: TripCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    trip = Trip(
        name=trip_in.name,
        destination=trip_in.destination,
        start_date=trip_in.start_date,
        end_date=trip_in.end_date,
        budget=trip_in.budget or 0.0,
        currency=trip_in.currency or "INR",
        group_id=trip_in.group_id,
        created_by_id=current_user.id
    )
    db.add(trip)
    db.flush()

    # Add creator as participant
    p = TripParticipant(trip_id=trip.id, user_id=current_user.id)
    db.add(p)

    # Add other invited participants
    if trip_in.participant_ids:
        for uid in trip_in.participant_ids:
            if uid != current_user.id:
                p_extra = TripParticipant(trip_id=trip.id, user_id=uid)
                db.add(p_extra)

    log = ActivityLog(
        user_id=current_user.id,
        trip_id=trip.id,
        action="CREATE_TRIP",
        details=f"Created trip '{trip.name}'"
    )
    db.add(log)

    db.commit()
    db.refresh(trip)
    return TripOut.model_validate(trip)

@router.get("/{trip_id}", response_model=TripOut)
def get_trip(trip_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    is_part = db.query(TripParticipant).filter(
        TripParticipant.trip_id == trip_id, TripParticipant.user_id == current_user.id
    ).first()
    if not is_part:
        raise HTTPException(status_code=403, detail="You are not a participant in this trip")

    return TripOut.model_validate(trip)

@router.put("/{trip_id}", response_model=TripOut)
def update_trip(
    trip_id: int,
    trip_in: TripUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    if trip.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only trip creator can modify trip settings")

    if trip_in.name is not None:
        trip.name = trip_in.name
    if trip_in.destination is not None:
        trip.destination = trip_in.destination
    if trip_in.start_date is not None:
        trip.start_date = trip_in.start_date
    if trip_in.end_date is not None:
        trip.end_date = trip_in.end_date
    if trip_in.budget is not None:
        trip.budget = trip_in.budget
    if trip_in.currency is not None:
        trip.currency = trip_in.currency

    db.commit()
    db.refresh(trip)
    return TripOut.model_validate(trip)

@router.delete("/{trip_id}")
def delete_trip(trip_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    if trip.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only trip creator can delete the trip")

    db.delete(trip)
    db.commit()
    return {"message": "Trip deleted successfully"}

@router.post("/{trip_id}/participants/{user_id}", response_model=TripParticipantOut)
def add_trip_participant(
    trip_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    user_to_add = db.query(User).filter(User.id == user_id).first()
    if not user_to_add:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(TripParticipant).filter(
        TripParticipant.trip_id == trip_id, TripParticipant.user_id == user_id
    ).first()
    if existing:
        return TripParticipantOut.model_validate(existing)

    p = TripParticipant(trip_id=trip_id, user_id=user_id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return TripParticipantOut.model_validate(p)

@router.get("/{trip_id}/balances", response_model=GroupBalanceSummary)
def get_trip_balances(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    summary = compute_balances_and_settlements(db, trip_id=trip_id)
    return summary

@router.delete("/{trip_id}")
def delete_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the trip creator can delete this trip")

    db.delete(trip)
    db.commit()
    return {"message": "Trip deleted successfully"}
