from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api.schemas import PositionPatch
from core.portfolio import compute_portfolio
from core.purification_engine import compute_purification
from core.zakat_engine import compute_zakat
from db.models import Position, get_db

router = APIRouter(prefix="/api/positions", tags=["positions"])


@router.get("")
async def list_positions(db: Session = Depends(get_db)):
    rows = db.query(Position).filter(Position.deleted_at.is_(None)).all()
    return [{"id": p.id, "ticker": p.ticker, "shares": p.shares,
             "price": p.price, "version": p.version} for p in rows]


@router.patch("/{position_id}")
async def patch_position(position_id: str, patch: PositionPatch,
                         db: Session = Depends(get_db)):
    pos = db.query(Position).filter(Position.id == position_id).first()
    if not pos:
        raise HTTPException(404, detail={"code": "not_found"})
    if patch.version != pos.version:
        raise HTTPException(409, detail={"code": "version_conflict",
                                          "expected": pos.version,
                                          "actual": patch.version})
    for field in ("shares", "price", "dividend", "ratio"):
        v = getattr(patch, field)
        if v is not None:
            setattr(pos, field, str(v))
    pos.version += 1
    db.commit()
    db.refresh(pos)
    return {"id": pos.id, "version": pos.version}


@router.get("/{position_id}/derivation")
async def derivation(position_id: str, db: Session = Depends(get_db)):
    pos = db.query(Position).filter(Position.id == position_id).first()
    if not pos:
        raise HTTPException(404, detail={"code": "not_found"})

    currency = pos.currency or "USD"
    dividend = Decimal(pos.dividend) if pos.dividend is not None else Decimal("0")
    ratio = Decimal(pos.ratio) if pos.ratio is not None else Decimal("0")
    purif = compute_purification(dividend, ratio)

    price = Decimal(pos.price) if pos.price is not None else Decimal("0")
    shares = Decimal(pos.shares) if pos.shares is not None else Decimal("0")
    mv = price * shares
    zakat = compute_zakat(mv)

    # Portfolio context: nisab is portfolio-level, not per-position.
    portfolio = compute_portfolio(db, "aaoifi_long_term")

    return {
        "position_id": pos.id,
        "ticker": pos.ticker,
        "purification": {
            "result": str(purif),
            "currency": currency,
            "terms": [
                {"label": "Dividend", "value": str(dividend),
                 "unit": "money", "currency": currency},
                {"label": "Non-permissible ratio", "value": str(ratio),
                 "unit": "ratio"},
            ],
        },
        "zakat": {
            "result": str(zakat),
            "base_result": str(mv),
            "rate": "0.025",
            "currency": currency,
            "portfolio_nisab_status": "below" if portfolio.below_nisab else "above",
            "portfolio_zakat_due": str(portfolio.zakat),
        },
    }
