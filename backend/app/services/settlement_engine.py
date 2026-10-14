from decimal import Decimal, ROUND_HALF_UP
from typing import List, Dict, Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.models.user import User
from app.models.group import Group, GroupMember
from app.models.trip import Trip, TripParticipant
from app.models.expense import Expense, ExpenseSplit
from app.models.settlement import Settlement
from app.schemas.settlement import (
    MemberBalance,
    SuggestedTransfer,
    GroupBalanceSummary,
    SettlementOut
)

TWO_PLACES = Decimal("0.01")

def quantize_currency(amount: Decimal) -> Decimal:
    return amount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

def compute_balances_and_settlements(
    db: Session,
    group_id: Optional[int] = None,
    trip_id: Optional[int] = None
) -> GroupBalanceSummary:
    """
    Computes accurate member balances and minimal debt settlement transfers for a group or trip.
    """
    # 1. Fetch participants
    member_users: Dict[int, User] = {}
    if group_id:
        group_members = db.query(GroupMember).filter(GroupMember.group_id == group_id).all()
        for gm in group_members:
            if gm.user:
                member_users[gm.user_id] = gm.user
    elif trip_id:
        trip_parts = db.query(TripParticipant).filter(TripParticipant.trip_id == trip_id).all()
        for tp in trip_parts:
            if tp.user:
                member_users[tp.user_id] = tp.user

    # Initialize tracking structures
    total_paid: Dict[int, Decimal] = {uid: Decimal("0.00") for uid in member_users}
    total_allocated: Dict[int, Decimal] = {uid: Decimal("0.00") for uid in member_users}
    settled_sent: Dict[int, Decimal] = {uid: Decimal("0.00") for uid in member_users}
    settled_received: Dict[int, Decimal] = {uid: Decimal("0.00") for uid in member_users}

    # 2. Query expenses
    expense_query = db.query(Expense)
    if group_id:
        expense_query = expense_query.filter(Expense.group_id == group_id)
    elif trip_id:
        expense_query = expense_query.filter(Expense.trip_id == trip_id)
    expenses = expense_query.all()

    total_group_spending = Decimal("0.00")

    for exp in expenses:
        total_group_spending += Decimal(str(exp.amount))
        payer_id = exp.payer_id
        if payer_id not in total_paid:
            # Payer might not be explicitly listed in members, fetch user
            user = db.query(User).filter(User.id == payer_id).first()
            if user:
                member_users[payer_id] = user
                total_paid[payer_id] = Decimal("0.00")
                total_allocated[payer_id] = Decimal("0.00")
                settled_sent[payer_id] = Decimal("0.00")
                settled_received[payer_id] = Decimal("0.00")

        total_paid[payer_id] += Decimal(str(exp.amount))

        for split in exp.splits:
            uid = split.user_id
            if uid not in total_allocated:
                user = db.query(User).filter(User.id == uid).first()
                if user:
                    member_users[uid] = user
                    total_paid[uid] = Decimal("0.00")
                    total_allocated[uid] = Decimal("0.00")
                    settled_sent[uid] = Decimal("0.00")
                    settled_received[uid] = Decimal("0.00")

            total_allocated[uid] += Decimal(str(split.allocated_amount))

    # 3. Query settlements
    settlement_query = db.query(Settlement).filter(Settlement.status == "COMPLETED")
    if group_id:
        settlement_query = settlement_query.filter(Settlement.group_id == group_id)
    elif trip_id:
        settlement_query = settlement_query.filter(Settlement.trip_id == trip_id)
    completed_settlements = settlement_query.all()

    for s in completed_settlements:
        p_id = s.payer_id
        r_id = s.payee_id
        s_amt = Decimal(str(s.amount))

        if p_id in settled_sent:
            settled_sent[p_id] += s_amt
        if r_id in settled_received:
            settled_received[r_id] += s_amt

    # 4. Compute Net Balances
    member_balances: List[MemberBalance] = []
    debtors = []    # list of [user_id, amount_owed]
    creditors = []  # list of [user_id, amount_receivable]

    for uid, user in member_users.items():
        paid = quantize_currency(total_paid.get(uid, Decimal("0.00")))
        allocated = quantize_currency(total_allocated.get(uid, Decimal("0.00")))
        sent = quantize_currency(settled_sent.get(uid, Decimal("0.00")))
        received = quantize_currency(settled_received.get(uid, Decimal("0.00")))

        # Net balance = (what I paid + settlements I sent) - (what I consumed + settlements I received)
        net = (paid + sent) - (allocated + received)
        net = quantize_currency(net)

        member_balances.append(
            MemberBalance(
                user_id=uid,
                full_name=user.full_name,
                username=user.username,
                email=user.email,
                avatar_url=user.avatar_url,
                total_paid=paid,
                total_allocated=allocated,
                net_balance=net
            )
        )

        if net < Decimal("-0.009"):
            debtors.append([uid, abs(net)])
        elif net > Decimal("0.009"):
            creditors.append([uid, net])

    # 5. Greedy Min-Cash-Flow Debt Simplification Algorithm
    suggested_transfers: List[SuggestedTransfer] = []

    # Sort debtors descending by debt, creditors descending by credit
    debtors.sort(key=lambda x: x[1], reverse=True)
    creditors.sort(key=lambda x: x[1], reverse=True)

    d_idx = 0
    c_idx = 0

    while d_idx < len(debtors) and c_idx < len(creditors):
        debtor_id, debt = debtors[d_idx]
        creditor_id, credit = creditors[c_idx]

        transfer_amount = min(debt, credit)
        transfer_amount = quantize_currency(transfer_amount)

        if transfer_amount > Decimal("0.00"):
            suggested_transfers.append(
                SuggestedTransfer(
                    payer_id=debtor_id,
                    payer_name=member_users[debtor_id].full_name,
                    payee_id=creditor_id,
                    payee_name=member_users[creditor_id].full_name,
                    amount=transfer_amount
                )
            )

        debtors[d_idx][1] -= transfer_amount
        creditors[c_idx][1] -= transfer_amount

        if debtors[d_idx][1] <= Decimal("0.009"):
            d_idx += 1
        if creditors[c_idx][1] <= Decimal("0.009"):
            c_idx += 1

    # Pending settlements
    pending_query = db.query(Settlement).filter(Settlement.status == "PENDING")
    if group_id:
        pending_query = pending_query.filter(Settlement.group_id == group_id)
    elif trip_id:
        pending_query = pending_query.filter(Settlement.trip_id == trip_id)
    pending_settlements = [SettlementOut.model_validate(s) for s in pending_query.all()]

    return GroupBalanceSummary(
        total_spending=quantize_currency(total_group_spending),
        member_balances=member_balances,
        suggested_transfers=suggested_transfers,
        pending_settlements=pending_settlements
    )
