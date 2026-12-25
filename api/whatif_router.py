from decimal import Decimal, DecimalException
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from api.current_user import get_current_username
from api.schemas import Money, Ratio
from core.portfolio import compute_portfolio, InsufficientData
from db.models import AuditModel, Position, SnapshotModel, get_db
from db.util import utcnow
from api.snapshots_router import snapshot_currency
from core.settings import SUPPORTED_RULESETS

router = APIRouter(prefix="/api/whatif", tags=["whatif"])


class WhatIfRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    gold_price_per_gram: Money | None = Field(None, ge=10, le=1000)
    fx_rates: dict[str, Ratio] | None = None
    ruleset: str


class WhatIfResponse(BaseModel):
    nisab_before: Money
    nisab_after: Money
    below_nisab_before: bool
    below_nisab_after: bool
    nisab_threshold_crossed: bool
    zakat_before: Money
    zakat_after: Money
    zakat_delta: Money
    affected_position_ids: list[str]


def _validate_request(req: WhatIfRequest) -> None:
    if req.fx_rates:
        raise HTTPException(422, detail={
            "code": "fx_not_supported",
            "message": "FX override is not implemented; omit fx_rates.",
        })
    if req.ruleset not in SUPPORTED_RULESETS:
        raise HTTPException(422, detail={
            "code": "ruleset_not_supported",
            "message": f"Only {sorted(SUPPORTED_RULESETS)} are implemented; got {req.ruleset!r}.",
        })


@router.post("/preview", response_model=WhatIfResponse)
async def preview(req: WhatIfRequest, response: Response,
                  db: Session = Depends(get_db),
                  username: str = Depends(get_current_username)):
    response.headers["Cache-Control"] = "no-store"
    _validate_request(req)

    snap = db.query(SnapshotModel).filter(
        SnapshotModel.user_id == username
    ).order_by(SnapshotModel.as_of.desc()).first()
    if snap:
        quote_currency = snapshot_currency(db, snap)
        if quote_currency and db.query(Position).filter(
            Position.deleted_at.is_(None), Position.user_id == username,
            Position.currency != quote_currency
        ).first():
            raise HTTPException(422, detail={"code": "gold_currency_mismatch",
                                            "message": "Gold and portfolio currencies differ."})
    try:
        baseline_gold = Decimal(snap.gold_price_per_gram) if snap else None
        base = compute_portfolio(db, req.ruleset, gold_override=baseline_gold, user_id=username)
        alt_gold = req.gold_price_per_gram if req.gold_price_per_gram is not None else baseline_gold
        alt = compute_portfolio(db, req.ruleset, gold_override=alt_gold, user_id=username)
    except InsufficientData as exc:
        raise HTTPException(422, detail={"code": exc.code, "message": exc.message})
    except (DecimalException, TypeError, ValueError):
        raise HTTPException(422, detail={"code": "invalid_gold_price"})

    return WhatIfResponse(
        nisab_before=base.nisab,
        nisab_after=alt.nisab,
        below_nisab_before=base.below_nisab,
        below_nisab_after=alt.below_nisab,
        nisab_threshold_crossed=base.below_nisab != alt.below_nisab,
        zakat_before=base.zakat,
        zakat_after=alt.zakat,
        zakat_delta=alt.zakat - base.zakat,
        affected_position_ids=[p.id for p in alt.positions if p.changed],
    )


@router.post("/apply")
async def apply(req: WhatIfRequest, db: Session = Depends(get_db),
                username: str = Depends(get_current_username)):
    _validate_request(req)
    snap = db.query(SnapshotModel).filter(
        SnapshotModel.user_id == username
    ).order_by(SnapshotModel.as_of.desc()).first()
    if not snap:
        raise HTTPException(404, detail={"code": "no_snapshot"})
    old = {"gold": snap.gold_price_per_gram, "fx": dict(snap.fx_rates or {})}
    if req.gold_price_per_gram is not None:
        snap.gold_price_per_gram = str(req.gold_price_per_gram)
    if req.fx_rates:
        snap.fx_rates = {**(snap.fx_rates or {}),
                         **{k: str(v) for k, v in req.fx_rates.items()}}
    db.add(AuditModel(actor="user", field="snapshot.apply", old=old,
                      new={"gold": snap.gold_price_per_gram, "fx": snap.fx_rates},
                      at=utcnow()))
    db.commit()
    return {"snapshot_id": snap.id}