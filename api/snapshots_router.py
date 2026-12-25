from datetime import date
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from core.settings import SUPPORTED_RULESETS
from db.models import AuditModel, SnapshotModel, get_db
from db.util import utcnow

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
def list_snapshots(db: Session = Depends(get_db)):
    return [serialize_snapshot(row) for row in
            db.query(SnapshotModel).order_by(SnapshotModel.as_of.desc()).all()]


@router.post("")
def save_snapshot(body: SnapshotInput, db: Session = Depends(get_db)):
    if body.ruleset not in SUPPORTED_RULESETS:
        raise HTTPException(422, detail={"code": "ruleset_not_supported",
                                         "message": "Unsupported ruleset."})
    day = body.as_of.isoformat()
    row = db.query(SnapshotModel).filter(SnapshotModel.as_of == day).first()
    old = serialize_snapshot(row) if row else None
    if row:
        row.gold_price_per_gram = str(body.gold_price_per_gram)
        row.ruleset = body.ruleset
        field = "snapshot.update"
    else:
        row = SnapshotModel(id=uuid4().hex[:26], as_of=day,
                            gold_price_per_gram=str(body.gold_price_per_gram),
                            ruleset=body.ruleset, fx_rates={})
        db.add(row)
        field = "snapshot.create"
    db.add(AuditModel(actor="user", field=field, old=old,
                      new=serialize_snapshot(row), at=utcnow()))
    db.commit()
    return serialize_snapshot(row)
