from decimal import Decimal
from datetime import date
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.current_user import get_current_username
from core.portfolio import compute_portfolio, InsufficientData
from db.models import AuditModel, Position, SnapshotModel, get_db
from db.util import utcnow
from api.snapshots_router import snapshot_currency
from core.settings import NISAB_GRAMS_GOLD

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


@router.get("")
def portfolio(db: Session = Depends(get_db),
              username: str = Depends(get_current_username)):
    rows = db.query(Position).filter(
        Position.deleted_at.is_(None), Position.user_id == username
    ).all()
    currencies = {p.currency for p in rows if p.currency}
    mixed = len(currencies) > 1
    total = sum((Decimal(p.price or "0") * Decimal(p.shares or "0") for p in rows), Decimal("0"))
    common = {"total_value": format(total, "f"), "position_count": len(rows),
              "currency": next(iter(currencies)) if len(currencies) == 1 else None,
              "mixed_currency": mixed}
    snap = db.query(SnapshotModel).filter(
        SnapshotModel.user_id == username
    ).order_by(SnapshotModel.as_of.desc()).first()
    if snap is None:
        return {"status": "unknown", "reason": "no_gold_price", **common}
    quote_currency = snapshot_currency(db, snap)
    if quote_currency and currencies and currencies != {quote_currency}:
        return {"status": "unknown", "reason": "gold_currency_mismatch", **common}
    try:
        result = compute_portfolio(db, snap.ruleset, Decimal(snap.gold_price_per_gram),
                                   user_id=username)
    except InsufficientData as exc:
        return {"status": "unknown", "reason": exc.code, **common}
    return {"status": "ok", **common, "nisab": format(result.nisab, "f"),
            "below_nisab": result.below_nisab, "zakat": format(result.zakat, "f"),
            "gold_price_per_gram": snap.gold_price_per_gram,
            "ruleset": snap.ruleset, "as_of": snap.as_of,
            "nisab_grams_gold": str(NISAB_GRAMS_GOLD)}


@router.post("/sample")
def load_sample_portfolio(db: Session = Depends(get_db),
                          username: str = Depends(get_current_username)):
    samples = [
        ("AAPL", "10", "230.00", "10.00", "0.0102"),
        ("MSFT", "5", "410.00", "3.75", "0.0040"),
        ("NVDA", "10", "365.00", "1.00", "0.0000"),
        ("XYZ", "100", None, None, None),
    ]
    existing = db.query(Position).filter(
        Position.deleted_at.is_(None), Position.user_id == username
    ).all()
    if any(p.ticker in {row[0] for row in samples} for p in existing):
        raise HTTPException(409, detail={"code": "sample_conflict",
                                         "message": "A sample ticker already exists."})
    if any(p.currency != "USD" for p in existing):
        raise HTTPException(422, detail={"code": "mixed_currency_unsupported",
                                         "message": "Sample holdings use USD."})
    try:
        for ticker, shares, price, dividend, ratio in samples:
            pid = (f"pos_{ticker.lower()}_0"
                   if username == "admin"
                   else f"pos_{ticker.lower()}_{uuid4().hex[:8]}")
            db.add(Position(id=pid, user_id=username, ticker=ticker, shares=shares,
                            currency="USD", price=price, dividend=dividend, ratio=ratio,
                            version=0))
        if db.query(SnapshotModel).filter(SnapshotModel.user_id == username).first() is None:
            snap = SnapshotModel(id=uuid4().hex[:26], user_id=username,
                                 as_of=date.today().isoformat(),
                                 gold_price_per_gram="85.00", ruleset="aaoifi_long_term",
                                 fx_rates={})
            db.add(snap)
            db.add(AuditModel(actor="user", field="snapshot.create", old=None,
                              new={"id": snap.id, "as_of": snap.as_of,
                                   "gold_price_per_gram": "85.00",
                                   "ruleset": snap.ruleset, "gold_currency": "USD"},
                              at=utcnow()))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, detail={"code": "sample_conflict",
                                         "message": "Sample positions already exist."})
    except Exception:
        db.rollback()
        raise
    return {"inserted": len(samples)}