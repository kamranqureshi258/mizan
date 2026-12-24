from __future__ import annotations
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from sqlalchemy.orm import Session
from db.models import Position

NISAB_GRAMS = Decimal("85")
ZAKAT_RATE = Decimal("0.025")
DEFAULT_GOLD = Decimal("85")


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
                      gold_override: Decimal | None = None,
                      fx_override: dict | None = None) -> PortfolioResult:
    rows = db.query(Position).filter(Position.deleted_at.is_(None)).all()
    total = Decimal("0")
    summaries: list[PositionSummary] = []
    currencies: set[str] = set()

    for p in rows:
        currencies.add(p.currency or "USD")
        price = Decimal(p.price) if p.price is not None else None
        shares = _d(p.shares)
        mv = (price or Decimal("0")) * shares
        total += mv
        summaries.append(PositionSummary(
            id=p.id, ticker=p.ticker, shares=shares,
            price=price, market_value=mv, changed=False,
        ))

    gold = gold_override if gold_override is not None else DEFAULT_GOLD
    nisab = (NISAB_GRAMS * gold).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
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
