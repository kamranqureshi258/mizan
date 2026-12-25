from __future__ import annotations
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from sqlalchemy.orm import Session
from core.settings import NISAB_GRAMS_GOLD, ZAKAT_RATE
from db.models import Position


class InsufficientData(Exception):
    def __init__(self, code: str, message: str):
        self.code = code
        self.message = message
        super().__init__(message)


@dataclass
class PositionSummary:
    id: str
    ticker: str
    shares: Decimal
    price: Decimal | None
    market_value: Decimal
    changed: bool = False


@dataclass
class PortfolioResult:
    nisab: Decimal
    below_nisab: bool
    zakat: Decimal
    total_value: Decimal
    positions: list[PositionSummary] = field(default_factory=list)
    mixed_currency: bool = False


def _d(v) -> Decimal:
    return Decimal(str(v)) if v is not None else Decimal("0")


def compute_portfolio(db: Session, ruleset: str,
                      gold_override: Decimal | None,
                      user_id: str = "admin") -> PortfolioResult:
    if ruleset != "aaoifi_long_term":
        raise InsufficientData("ruleset_not_supported", "Unsupported ruleset.")
    if gold_override is None:
        raise InsufficientData("no_gold_price", "A gold price is required.")
    if not gold_override.is_finite() or gold_override <= 0:
        raise InsufficientData("invalid_gold_price", "Gold price must be positive and finite.")
    rows = db.query(Position).filter(Position.deleted_at.is_(None), Position.user_id == user_id).all()
    total = Decimal("0")
    summaries: list[PositionSummary] = []
    currencies: set[str] = set()

    for p in rows:
        if not p.currency:
            raise InsufficientData("no_currency", "Every position requires a currency.")
        currencies.add(p.currency)
        price = Decimal(p.price) if p.price is not None else None
        shares = _d(p.shares)
        mv = (price or Decimal("0")) * shares
        total += mv
        summaries.append(PositionSummary(
            id=p.id, ticker=p.ticker, shares=shares,
            price=price, market_value=mv, changed=False,
        ))

    if len(currencies) > 1:
        raise InsufficientData("mixed_currency_unsupported", "Currency conversion is not supported.")
    nisab = (NISAB_GRAMS_GOLD * gold_override).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    below = total < nisab
    zakat = (Decimal("0") if below
             else (total * ZAKAT_RATE).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    return PortfolioResult(
        nisab=nisab,
        below_nisab=below,
        zakat=zakat,
        total_value=total,
        positions=summaries,
        mixed_currency=len(currencies) > 1,
    )
