from decimal import Decimal, DecimalException
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api.current_user import get_current_username
from api.schemas import PositionPatch
from core.portfolio import compute_portfolio, InsufficientData
from core.settings import ZAKAT_RATE
from core.purification_engine import compute_purification
from core.zakat_engine import compute_zakat
from db.models import Position, SnapshotModel, get_db
from api.snapshots_router import snapshot_currency

router = APIRouter(prefix="/api/positions", tags=["positions"])


@router.get("")
async def list_positions(db: Session = Depends(get_db),
                         username: str = Depends(get_current_username)):
    rows = db.query(Position).filter(
        Position.deleted_at.is_(None), Position.user_id == username
    ).all()
    return [{"id": p.id, "ticker": p.ticker, "shares": p.shares,
             "price": p.price, "currency": p.currency, "version": p.version} for p in rows]


@router.patch("/{position_id}")
async def patch_position(position_id: str, patch: PositionPatch,
                         db: Session = Depends(get_db),
                         username: str = Depends(get_current_username)):
    pos = db.query(Position).filter(
        Position.id == position_id, Position.user_id == username
    ).first()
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
async def derivation(position_id: str, db: Session = Depends(get_db),
                     username: str = Depends(get_current_username)):
    pos = db.query(Position).filter(
        Position.id == position_id, Position.user_id == username
    ).first()
    if not pos:
        raise HTTPException(404, detail={"code": "not_found"})

    currency = pos.currency
    dividend = Decimal(pos.dividend) if pos.dividend is not None else Decimal("0")
    ratio = Decimal(pos.ratio) if pos.ratio is not None else Decimal("0")
    purif = compute_purification(dividend, ratio)

    price = Decimal(pos.price) if pos.price is not None else Decimal("0")
    shares = Decimal(pos.shares) if pos.shares is not None else Decimal("0")
    mv = price * shares
    zakat = compute_zakat(mv)

    snap = db.query(SnapshotModel).filter(
        SnapshotModel.user_id == username
    ).order_by(SnapshotModel.as_of.desc()).first()
    try:
        if snap is None:
            raise InsufficientData("no_gold_price", "A gold-price snapshot is required.")
        quote_currency = snapshot_currency(db, snap)
        if quote_currency and any(p.currency != quote_currency for p in
                db.query(Position).filter(
                    Position.deleted_at.is_(None), Position.user_id == username
                ).all()):
            raise InsufficientData("gold_currency_mismatch", "Gold and portfolio currencies differ.")
        try:
            gold = Decimal(snap.gold_price_per_gram)
        except (DecimalException, TypeError, ValueError):
            raise InsufficientData("invalid_gold_price", "Invalid snapshot gold price.")
        portfolio = compute_portfolio(db, snap.ruleset, gold_override=gold, user_id=username)
        nisab_status = "below" if portfolio.below_nisab else "above"
        portfolio_zakat_due = str(portfolio.zakat)
        nisab_reason = None
    except InsufficientData as exc:
        nisab_status = "unknown"
        portfolio_zakat_due = None
        nisab_reason = exc.code

    return {
        "position_id": pos.id,
        "ticker": pos.ticker,
        "as_of": snap.as_of if snap else None,
        "purification": {
            "missing_inputs": [name for name in ("dividend", "ratio") if getattr(pos, name) is None],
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
            "rate": str(ZAKAT_RATE),
            "currency": currency,
            "missing_inputs": [name for name in ("shares", "price") if getattr(pos, name) is None],
            "inputs_complete": pos.shares is not None and pos.price is not None,
            "portfolio_nisab_status": nisab_status,
            "portfolio_nisab_reason": nisab_reason,
            "portfolio_zakat_due": portfolio_zakat_due,
        },
    }