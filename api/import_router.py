from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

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
async def commit(rows: list[PositionBase], db: Session = Depends(get_db)):
    seen: set[str] = set()
    for i, row in enumerate(rows):
        if row.ticker in seen:
            raise HTTPException(409, detail={"code": "duplicate_ticker",
                                              "row": i, "ticker": row.ticker})
        seen.add(row.ticker)
    if not rows:
        return {"inserted": 0}
    try:
        for row in rows:
            db.add(PositionModel(
                id=f"pos_{row.ticker.lower()}_{i}", ticker=row.ticker,
                shares=str(row.shares), currency=row.currency,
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
