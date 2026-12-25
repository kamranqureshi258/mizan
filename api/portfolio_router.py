from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from core.portfolio import compute_portfolio, InsufficientData
from db.models import Position, SnapshotModel, get_db
from api.snapshots_router import snapshot_currency
from core.settings import NISAB_GRAMS_GOLD

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


@router.get("")
def portfolio(db: Session = Depends(get_db)):
    rows = db.query(Position).filter(Position.deleted_at.is_(None)).all()
    currencies = {p.currency for p in rows if p.currency}
    mixed = len(currencies) > 1
    total = sum((Decimal(p.price or "0") * Decimal(p.shares or "0") for p in rows), Decimal("0"))
    common = {"total_value": format(total, "f"), "position_count": len(rows),
              "currency": next(iter(currencies)) if len(currencies) == 1 else None,
              "mixed_currency": mixed}
    snap = db.query(SnapshotModel).order_by(SnapshotModel.as_of.desc()).first()
    if snap is None:
        return {"status": "unknown", "reason": "no_gold_price", **common}
    quote_currency = snapshot_currency(db, snap)
    if quote_currency and currencies and currencies != {quote_currency}:
        return {"status": "unknown", "reason": "gold_currency_mismatch", **common}
    try:
        result = compute_portfolio(db, snap.ruleset, Decimal(snap.gold_price_per_gram))
    except InsufficientData as exc:
        return {"status": "unknown", "reason": exc.code, **common}
    return {"status": "ok", **common, "nisab": format(result.nisab, "f"),
            "below_nisab": result.below_nisab, "zakat": format(result.zakat, "f"),
            "gold_price_per_gram": snap.gold_price_per_gram,
            "ruleset": snap.ruleset, "as_of": snap.as_of,
            "nisab_grams_gold": str(NISAB_GRAMS_GOLD)}
