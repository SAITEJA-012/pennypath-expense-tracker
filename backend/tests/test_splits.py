from decimal import Decimal
import pytest
from fastapi import HTTPException
from app.services.split_engine import calculate_splits
from app.schemas.expense import ExpenseSplitItem

def test_equal_split_even():
    total = Decimal("5000.00")
    participants = [1, 2, 3, 4, 5]
    splits = calculate_splits(total, "EQUAL", participants)

    assert len(splits) == 5
    assert sum(s["allocated_amount"] for s in splits) == total
    for s in splits:
        assert s["allocated_amount"] == Decimal("1000.00")

def test_equal_split_odd_penny():
    total = Decimal("100.00")
    participants = [1, 2, 3]
    splits = calculate_splits(total, "EQUAL", participants)

    assert len(splits) == 3
    # Check that penny remainder is accounted for and sum is strictly 100.00
    assert sum(s["allocated_amount"] for s in splits) == total
    assert splits[0]["allocated_amount"] == Decimal("33.34")
    assert splits[1]["allocated_amount"] == Decimal("33.33")
    assert splits[2]["allocated_amount"] == Decimal("33.33")

def test_exact_split_valid():
    total = Decimal("500.00")
    custom = [
        ExpenseSplitItem(user_id=1, split_value=Decimal("200.00")),
        ExpenseSplitItem(user_id=2, split_value=Decimal("300.00"))
    ]
    splits = calculate_splits(total, "EXACT", [1, 2], custom)
    assert sum(s["allocated_amount"] for s in splits) == total
    assert splits[0]["allocated_amount"] == Decimal("200.00")
    assert splits[1]["allocated_amount"] == Decimal("300.00")

def test_exact_split_invalid_sum():
    total = Decimal("500.00")
    custom = [
        ExpenseSplitItem(user_id=1, split_value=Decimal("200.00")),
        ExpenseSplitItem(user_id=2, split_value=Decimal("250.00"))  # Sums to 450 != 500
    ]
    with pytest.raises(HTTPException) as exc_info:
        calculate_splits(total, "EXACT", [1, 2], custom)
    assert exc_info.value.status_code == 400

def test_percentage_split_valid():
    total = Decimal("1250.00")
    custom = [
        ExpenseSplitItem(user_id=1, split_value=Decimal("50.00")),
        ExpenseSplitItem(user_id=2, split_value=Decimal("30.00")),
        ExpenseSplitItem(user_id=3, split_value=Decimal("20.00"))
    ]
    splits = calculate_splits(total, "PERCENT", [1, 2, 3], custom)
    assert sum(s["allocated_amount"] for s in splits) == total
    assert splits[0]["allocated_amount"] == Decimal("625.00")
    assert splits[1]["allocated_amount"] == Decimal("375.00")
    assert splits[2]["allocated_amount"] == Decimal("250.00")

def test_shares_split_valid():
    total = Decimal("600.00")
    custom = [
        ExpenseSplitItem(user_id=1, split_value=Decimal("1.00")),
        ExpenseSplitItem(user_id=2, split_value=Decimal("2.00")),
        ExpenseSplitItem(user_id=3, split_value=Decimal("3.00"))
    ]
    splits = calculate_splits(total, "SHARES", [1, 2, 3], custom)
    assert sum(s["allocated_amount"] for s in splits) == total
    assert splits[0]["allocated_amount"] == Decimal("100.00")
    assert splits[1]["allocated_amount"] == Decimal("200.00")
    assert splits[2]["allocated_amount"] == Decimal("300.00")
