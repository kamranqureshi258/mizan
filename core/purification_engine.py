from decimal import Decimal, ROUND_HALF_UP

def compute_purification(dividend: Decimal, ratio: Decimal) -> Decimal:
    return (dividend * ratio).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
