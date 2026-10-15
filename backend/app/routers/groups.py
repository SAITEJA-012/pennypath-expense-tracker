from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List
from app.database import get_db
from app.models.user import User
from app.models.group import Group, GroupMember, GroupInvitation
from app.models.activity import ActivityLog
from app.models.notification import Notification
from app.schemas.group import GroupCreate, GroupUpdate, GroupOut, GroupMemberOut, JoinGroupRequest
from app.schemas.settlement import GroupBalanceSummary
from app.services.auth import get_current_user
from app.services.settlement_engine import compute_balances_and_settlements

router = APIRouter(prefix="/groups", tags=["Groups"])

@router.get("", response_model=List[GroupOut])
def get_user_groups(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    user_memberships = db.query(GroupMember).filter(GroupMember.user_id == current_user.id).all()
    group_ids = [m.group_id for m in user_memberships]
    groups = db.query(Group).filter(Group.id.in_(group_ids)).order_by(desc(Group.created_at)).all()
    return [GroupOut.model_validate(g) for g in groups]

@router.post("", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
def create_group(group_in: GroupCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    group = Group(
        name=group_in.name,
        description=group_in.description,
        avatar_url=group_in.avatar_url,
        created_by_id=current_user.id
    )
    db.add(group)
    db.flush()

    # Add creator as admin member
    membership = GroupMember(
        group_id=group.id,
        user_id=current_user.id,
        role="admin"
    )
    db.add(membership)

    log = ActivityLog(
        user_id=current_user.id,
        group_id=group.id,
        action="CREATE_GROUP",
        details=f"Created group '{group.name}'"
    )
    db.add(log)

    db.commit()
    db.refresh(group)
    return GroupOut.model_validate(group)

@router.get("/{group_id}", response_model=GroupOut)
def get_group_details(group_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    is_member = db.query(GroupMember).filter(
        GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
    ).first()
    if not is_member:
        raise HTTPException(status_code=403, detail="You are not a member of this group")

    return GroupOut.model_validate(group)

@router.put("/{group_id}", response_model=GroupOut)
def update_group(
    group_id: int,
    group_in: GroupUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    # Check admin role
    member = db.query(GroupMember).filter(
        GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
    ).first()
    if not member or member.role != "admin":
        raise HTTPException(status_code=403, detail="Admin privileges required to edit group")

    if group_in.name is not None:
        group.name = group_in.name
    if group_in.description is not None:
        group.description = group_in.description
    if group_in.avatar_url is not None:
        group.avatar_url = group_in.avatar_url

    db.commit()
    db.refresh(group)
    return GroupOut.model_validate(group)

@router.delete("/{group_id}")
def delete_group(group_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    is_admin = (group.created_by_id == current_user.id)
    if not is_admin:
        member = db.query(GroupMember).filter(
            GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
        ).first()
        if member and member.role == "admin":
            is_admin = True

    if not is_admin:
        raise HTTPException(status_code=403, detail="Only group admin or creator can delete the group")

    db.delete(group)
    db.commit()
    return {"message": "Group deleted successfully"}

@router.post("/join", response_model=GroupOut)
def join_group_by_code(
    body: JoinGroupRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    group = db.query(Group).filter(Group.invite_code == body.invite_code.strip()).first()
    if not group:
        raise HTTPException(status_code=404, detail="Invalid group invitation code")

    existing_member = db.query(GroupMember).filter(
        GroupMember.group_id == group.id, GroupMember.user_id == current_user.id
    ).first()
    if existing_member:
        return GroupOut.model_validate(group)

    membership = GroupMember(
        group_id=group.id,
        user_id=current_user.id,
        role="member"
    )
    db.add(membership)

    log = ActivityLog(
        user_id=current_user.id,
        group_id=group.id,
        action="JOIN_GROUP",
        details=f"{current_user.full_name} joined the group"
    )
    db.add(log)

    notif = Notification(
        user_id=group.created_by_id,
        title=f"New member joined {group.name}",
        message=f"{current_user.full_name} joined your group.",
        type="INVITE",
        link=f"/groups/{group.id}"
    )
    db.add(notif)

    db.commit()
    db.refresh(group)
    return GroupOut.model_validate(group)

@router.post("/{group_id}/members/{user_id}", response_model=GroupMemberOut)
def add_member(
    group_id: int,
    user_id: int,
    role: str = "member",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    user_to_add = db.query(User).filter(User.id == user_id).first()
    if not user_to_add:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(GroupMember).filter(
        GroupMember.group_id == group_id, GroupMember.user_id == user_id
    ).first()
    if existing:
        return GroupMemberOut.model_validate(existing)

    membership = GroupMember(
        group_id=group_id,
        user_id=user_id,
        role=role
    )
    db.add(membership)

    log = ActivityLog(
        user_id=current_user.id,
        group_id=group_id,
        action="ADD_MEMBER",
        details=f"Added {user_to_add.full_name} to the group"
    )
    db.add(log)

    notif = Notification(
        user_id=user_id,
        title=f"Added to group '{group.name}'",
        message=f"{current_user.full_name} added you to the group '{group.name}'",
        type="INVITE",
        link=f"/groups/{group_id}"
    )
    db.add(notif)

    db.commit()
    db.refresh(membership)
    return GroupMemberOut.model_validate(membership)

@router.delete("/{group_id}/members/{user_id}")
def remove_member(
    group_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    # Only admin, creator, or self can remove
    is_admin = (group.created_by_id == current_user.id)
    if not is_admin:
        admin_member = db.query(GroupMember).filter(
            GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
        ).first()
        if admin_member and admin_member.role == "admin":
            is_admin = True

    if not is_admin and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Permission denied")

    membership = db.query(GroupMember).filter(
        GroupMember.group_id == group_id, GroupMember.user_id == user_id
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Member not in group")

    db.delete(membership)
    db.commit()
    return {"message": "Member removed from group"}

@router.get("/{group_id}/balances", response_model=GroupBalanceSummary)
def get_group_balances(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    is_member = db.query(GroupMember).filter(
        GroupMember.group_id == group_id, GroupMember.user_id == current_user.id
    ).first()
    if not is_member:
        raise HTTPException(status_code=403, detail="You are not a member of this group")

    summary = compute_balances_and_settlements(db, group_id=group_id)
    return summary

@router.get("/{group_id}/activity")
def get_group_activity(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    logs = db.query(ActivityLog).filter(
        ActivityLog.group_id == group_id
    ).order_by(desc(ActivityLog.created_at)).limit(30).all()
    
    return [
        {
            "id": l.id,
            "action": l.action,
            "details": l.details,
            "created_at": l.created_at,
            "user_name": l.user.full_name if l.user else "System"
        }
        for l in logs
    ]
