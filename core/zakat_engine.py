from decimal import Decimal, ROUND_HALF_UP

from core.settings import ZAKAT_RATE

def compute_zakat(market_value: Decimal, rate: Decimal = ZAKAT_RATE) -> Decimal:
    return (market_value * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
