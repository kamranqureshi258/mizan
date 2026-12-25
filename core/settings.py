"""Calculation assumptions used by the ledger. Review for your chosen fiqh position."""
import os
from decimal import Decimal


def _positive_decimal(name: str, default: str) -> Decimal:
    value = Decimal(os.getenv(name, default))
    if not value.is_finite() or value <= 0:
        raise ValueError(f"{name} must be a positive finite decimal")
    return value


ZAKAT_RATE = _positive_decimal("ZAKAT_RATE", "0.025")
NISAB_GRAMS_GOLD = _positive_decimal("NISAB_GRAMS_GOLD", "85")

SUPPORTED_RULESETS = {"aaoifi_long_term"}
