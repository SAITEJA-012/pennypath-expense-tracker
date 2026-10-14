from decimal import Decimal
from datetime import datetime, timezone
from app.models.user import User
from app.models.group import Group, GroupMember
from app.models.expense import Expense, ExpenseSplit, ExpenseCategory
from app.models.settlement import Settlement
from app.services.settlement_engine import compute_balances_and_settlements

def test_settlement_balance_and_transfers(db_session):
    # Setup 3 users
    u1 = User(email="test1@exp.com", username="u1", full_name="User One", hashed_password="pw")
    u2 = User(email="test2@exp.com", username="u2", full_name="User Two", hashed_password="pw")
    u3 = User(email="test3@exp.com", username="u3", full_name="User Three", hashed_password="pw")
    db_session.add_all([u1, u2, u3])
    db_session.flush()

    # Create Group
    grp = Group(name="Trip Group", created_by_id=u1.id, invite_code="TESTGRP")
    db_session.add(grp)
    db_session.flush()

    for u in [u1, u2, u3]:
        db_session.add(GroupMember(group_id=grp.id, user_id=u.id))

    cat = ExpenseCategory(name="Food", icon="utensils", color="#ff0000", is_default=True)
    db_session.add(cat)
    db_session.flush()

    # U1 pays 300, split equally between U1, U2, U3 (100 each)
    exp = Expense(
        title="Dinner",
        amount=Decimal("300.00"),
        category_id=cat.id,
        payer_id=u1.id,
        creator_id=u1.id,
        group_id=grp.id,
        split_method="EQUAL",
        date=datetime.now(timezone.utc)
    )
    db_session.add(exp)
    db_session.flush()

    for u in [u1, u2, u3]:
        db_session.add(ExpenseSplit(expense_id=exp.id, user_id=u.id, allocated_amount=Decimal("100.00"), split_value=Decimal("1.0")))
    db_session.commit()

    # Calculate balances
    summary = compute_balances_and_settlements(db_session, group_id=grp.id)
    assert summary.total_spending == Decimal("300.00")

    balance_map = {m.user_id: m.net_balance for m in summary.member_balances}
    # U1 paid 300, consumed 100 -> net +200
    assert balance_map[u1.id] == Decimal("200.00")
    # U2 paid 0, consumed 100 -> net -100
    assert balance_map[u2.id] == Decimal("-100.00")
    # U3 paid 0, consumed 100 -> net -100
    assert balance_map[u3.id] == Decimal("-100.00")

    # Suggested transfers: U2 pays U1 100, U3 pays U1 100
    assert len(summary.suggested_transfers) == 2
    transfers = summary.suggested_transfers
    payers = {t.payer_id for t in transfers}
    assert u2.id in payers
    assert u3.id in payers
    for t in transfers:
        assert t.payee_id == u1.id
        assert t.amount == Decimal("100.00")

    # Now record a settlement: U2 pays U1 100
    settle = Settlement(
        group_id=grp.id,
        payer_id=u2.id,
        payee_id=u1.id,
        amount=Decimal("100.00"),
        status="COMPLETED"
    )
    db_session.add(settle)
    db_session.commit()

    # Recompute balances
    updated_summary = compute_balances_and_settlements(db_session, group_id=grp.id)
    updated_balance_map = {m.user_id: m.net_balance for m in updated_summary.member_balances}
    assert updated_balance_map[u1.id] == Decimal("100.00")  # Was +200, received 100 -> now +100
    assert updated_balance_map[u2.id] == Decimal("0.00")    # Was -100, sent 100 -> now 0 (settled!)
    assert updated_balance_map[u3.id] == Decimal("-100.00") # Still owes 100

    # Only 1 transfer remains: U3 -> U1 100
    assert len(updated_summary.suggested_transfers) == 1
    assert updated_summary.suggested_transfers[0].payer_id == u3.id
    assert updated_summary.suggested_transfers[0].payee_id == u1.id
    assert updated_summary.suggested_transfers[0].amount == Decimal("100.00")
