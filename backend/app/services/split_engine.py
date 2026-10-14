from decimal import Decimal, ROUND_HALF_UP, ROUND_DOWN
from typing import List, Dict
from fastapi import HTTPException, status
from app.schemas.expense import ExpenseSplitItem

TWO_PLACES = Decimal("0.01")

def quantize_currency(amount: Decimal) -> Decimal:
    return amount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

def calculate_splits(
    total_amount: Decimal,
    split_method: str,
    participants: List[int],
    custom_splits: List[ExpenseSplitItem] = None
) -> List[Dict]:
    """
    Calculates exact split allocations for each participant using decimal arithmetic.
    Guarantees: sum(allocated_amount) == total_amount down to the penny.
    """
    total_amount = quantize_currency(total_amount)
    method = split_method.upper()

    if not participants and not custom_splits:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one participant must be included in expense split"
        )

    # 1. EQUAL SPLIT
    if method == "EQUAL":
        target_users = participants if participants else [s.user_id for s in custom_splits]
        n = len(target_users)
        if n == 0:
            raise HTTPException(status_code=400, detail="No participants specified for equal split")

        base_share = (total_amount / Decimal(n)).quantize(TWO_PLACES, rounding=ROUND_DOWN)
        remainder = total_amount - (base_share * Decimal(n))
        remainder_cents = int((remainder * Decimal("100")).to_integral_value())

        result = []
        for i, uid in enumerate(target_users):
            allocated = base_share + (TWO_PLACES if i < remainder_cents else Decimal("0.00"))
            result.append({
                "user_id": uid,
                "split_value": Decimal("1.00"),
                "allocated_amount": allocated
            })
        return result

    # 2. EXACT AMOUNTS
    elif method == "EXACT":
        if not custom_splits:
            raise HTTPException(status_code=400, detail="Custom exact amounts required for EXACT split")
        total_allocated = Decimal("0.00")
        result = []
        for item in custom_splits:
            amt = quantize_currency(item.split_value or item.allocated_amount or Decimal("0.00"))
            total_allocated += amt
            result.append({
                "user_id": item.user_id,
                "split_value": amt,
                "allocated_amount": amt
            })
        if total_allocated != total_amount:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"The sum of exact splits ({total_allocated}) does not match the expense amount ({total_amount})"
            )
        return result

    # 3. PERCENTAGES
    elif method == "PERCENT":
        if not custom_splits:
            raise HTTPException(status_code=400, detail="Custom percentages required for PERCENT split")
        total_pct = sum(item.split_value or Decimal("0.00") for item in custom_splits)
        if abs(total_pct - Decimal("100.00")) > Decimal("0.01"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"The sum of percentages ({total_pct}%) must equal exactly 100%"
            )

        running_sum = Decimal("0.00")
        result = []
        for item in custom_splits:
            pct = item.split_value or Decimal("0.00")
            amt = (total_amount * (pct / Decimal("100.00"))).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
            running_sum += amt
            result.append({
                "user_id": item.user_id,
                "split_value": pct,
                "allocated_amount": amt
            })

        # Adjust penny discrepancy if any due to percentage rounding
        diff = total_amount - running_sum
        if diff != Decimal("0.00") and result:
            result[0]["allocated_amount"] += diff
        return result

    # 4. SHARES / WEIGHTS
    elif method == "SHARES":
        if not custom_splits:
            raise HTTPException(status_code=400, detail="Shares required for SHARES split")
        total_shares = sum(item.split_value or Decimal("1.00") for item in custom_splits)
        if total_shares <= Decimal("0.00"):
            raise HTTPException(status_code=400, detail="Total shares must be greater than zero")

        running_sum = Decimal("0.00")
        result = []
        for item in custom_splits:
            shares = item.split_value if item.split_value and item.split_value > 0 else Decimal("1.00")
            amt = (total_amount * (shares / total_shares)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
            running_sum += amt
            result.append({
                "user_id": item.user_id,
                "split_value": shares,
                "allocated_amount": amt
            })

        # Adjust penny discrepancy
        diff = total_amount - running_sum
        if diff != Decimal("0.00") and result:
            result[0]["allocated_amount"] += diff
        return result

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported split method '{split_method}'. Supported methods: EQUAL, EXACT, PERCENT, SHARES"
        )
