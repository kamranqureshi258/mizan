from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.current_user import get_current_username
from api.schemas import PositionBase
from db.models import Position as PositionModel, get_db

router = APIRouter(prefix="/api/import", tags=["import"])


@router.post("/preview")
async def preview(rows: list[PositionBase]):
    seen: dict[str, int] = {}
    errors: list[dict] = []
    for i, row in enumerate(rows):
        if row.ticker in seen:
            errors.append({"row": i, "ticker": row.ticker,
                           "code": "duplicate_ticker",
                           "message": f"ticker {row.ticker} already appears at row {seen[row.ticker]}"})
        else:
            seen[row.ticker] = i
    error_rows = {e["row"] for e in errors}
    valid = [row.model_dump() for i, row in enumerate(rows) if i not in error_rows]
    return {"valid": valid, "errors": errors}


@router.post("/commit")
async def commit(rows: list[PositionBase], db: Session = Depends(get_db),
                 username: str = Depends(get_current_username)):
    seen: set[str] = set()
    for i, row in enumerate(rows):
        if row.ticker in seen:
            raise HTTPException(409, detail={"code": "duplicate_ticker",
                                              "row": i, "ticker": row.ticker})
        seen.add(row.ticker)
    if not rows:
        return {"inserted": 0}

    currencies = {row.currency for row in rows}
    if len(currencies) > 1:
        raise HTTPException(422, detail={
            "code": "mixed_currency_unsupported",
            "message": "All positions in one import must share a currency in v0.2.",
            "currencies": sorted(currencies),
        })

    existing_rows = (
        db.query(PositionModel.currency)
          .filter(PositionModel.deleted_at.is_(None),
                  PositionModel.user_id == username)
          .distinct().all()
    )
    existing_currencies = {r[0] for r in existing_rows if r[0]}
    if existing_currencies and currencies != existing_currencies:
        raise HTTPException(422, detail={
            "code": "mixed_currency_unsupported",
            "message": "Batch currency must match existing portfolio currency in v0.2.",
            "existing": sorted(existing_currencies),
            "incoming": sorted(currencies),
        })

    try:
        for i, row in enumerate(rows):
            pid = (f"pos_{row.ticker.lower()}_{i}"
                   if username == "admin"
                   else f"pos_{row.ticker.lower()}_{uuid4().hex[:8]}")
            db.add(PositionModel(
                id=pid,
                user_id=username,
                ticker=row.ticker,
                shares=str(row.shares),
                currency=row.currency,
                cost_basis=str(row.cost_basis) if row.cost_basis is not None else None,
                version=0,
            ))
        db.commit()
    except IntegrityError as e:
        db.rollback()
        raise HTTPException(409, detail={"code": "integrity_error",
                                          "message": str(e.orig)})
    except Exception:
        db.rollback()
        raise
    return {"inserted": len(rows)}