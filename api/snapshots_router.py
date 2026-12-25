from datetime import date
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from api.current_user import get_current_username
from core.settings import SUPPORTED_RULESETS
from db.models import AuditModel, SnapshotModel, get_db
from db.util import utcnow
from providers import gold

router = APIRouter(prefix="/api/snapshots", tags=["snapshots"])


class SnapshotInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    gold_price_per_gram: Decimal = Field(ge=10, le=1000, allow_inf_nan=False)
    ruleset: str
    as_of: date = Field(default_factory=date.today)


def serialize_snapshot(row):
    return {"id": row.id, "as_of": row.as_of,
            "gold_price_per_gram": format(Decimal(row.gold_price_per_gram), "f"),
            "ruleset": row.ruleset}


@router.get("")
def list_snapshots(db: Session = Depends(get_db),
                   username: str = Depends(get_current_username)):
    rows = db.query(SnapshotModel).filter(
        SnapshotModel.user_id == username
    ).order_by(SnapshotModel.as_of.desc()).all()
    return [{**serialize_snapshot(row), "currency": snapshot_currency(db, row)} for row in rows]


@router.post("")
def save_snapshot(body: SnapshotInput, db: Session = Depends(get_db),
                  username: str = Depends(get_current_username)):
    if body.ruleset not in SUPPORTED_RULESETS:
        raise HTTPException(422, detail={"code": "ruleset_not_supported",
                                         "message": "Unsupported ruleset."})
    return upsert_snapshot(body, db, user_id=username)


def upsert_snapshot(body: SnapshotInput, db: Session, *,
                    gold_currency: str | None = None,
                    user_id: str = "admin"):
    day = body.as_of.isoformat()
    row = db.query(SnapshotModel).filter(
        SnapshotModel.as_of == day, SnapshotModel.user_id == user_id
    ).first()
    old = serialize_snapshot(row) if row else None
    if row:
        row.gold_price_per_gram = str(body.gold_price_per_gram)
        row.ruleset = body.ruleset
        field = "snapshot.update"
    else:
        row = SnapshotModel(id=uuid4().hex[:26], user_id=user_id, as_of=day,
                            gold_price_per_gram=str(body.gold_price_per_gram),
                            ruleset=body.ruleset, fx_rates={})
        db.add(row)
        field = "snapshot.create"
    db.add(AuditModel(actor="user", field=field, old=old,
                      new={**serialize_snapshot(row), "gold_currency": gold_currency}, at=utcnow()))
    db.commit()
    return serialize_snapshot(row)


@router.post("/refresh")
async def refresh_snapshot(db: Session = Depends(get_db),
                           username: str = Depends(get_current_username)):
    try:
        price = await gold.fetch_gold_usd_per_gram()
    except gold.GoldFetchError:
        raise HTTPException(503, detail={"code": "gold_fetch_failed",
                                         "message": "Gold price refresh failed. Try again later."})
    return upsert_snapshot(SnapshotInput(gold_price_per_gram=price,
                           ruleset="aaoifi_long_term"), db,
                           gold_currency="USD", user_id=username)


def snapshot_currency(db: Session, row: SnapshotModel) -> str | None:
    events = db.query(AuditModel).filter(AuditModel.field.in_(
        ["snapshot.create", "snapshot.update"])).order_by(AuditModel.id.desc())
    for event in events:
        if event.new and event.new.get("id") == row.id:
            return event.new.get("gold_currency")
    return None