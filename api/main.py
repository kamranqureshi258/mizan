from contextlib import asynccontextmanager
import os
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from api.auth_router import router as auth_router
from api.import_router import router as import_router
from api.password import hash_password
from api.portfolio_router import router as portfolio_router
from api.positions_router import router as positions_router
from api.session_auth import SessionAuthMiddleware
from api.snapshots_router import router as snapshots_router
from api.whatif_router import router as whatif_router
from db.models import Base, User, engine, ensure_schema, get_db

APP_VERSION = "0.8.0"


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_schema()
    import logging
    from api.snapshots_router import SnapshotInput, upsert_snapshot
    from db.models import SessionLocal, SnapshotModel
    from providers import gold

    with SessionLocal() as db:
        env_user = os.getenv("BASIC_AUTH_USER", "")
        env_pass = os.getenv("BASIC_AUTH_PASS", "")
        if env_user and env_pass:
            existing = db.query(User).filter(User.username == env_user).first()
            if not existing:
                db.add(User(
                    id=env_user,
                    username=env_user,
                    password_hash=hash_password(env_pass),
                ))
                db.commit()
        if db.query(SnapshotModel).first() is None:
            try:
                price = await gold.fetch_gold_usd_per_gram()
                upsert_snapshot(
                    SnapshotInput(gold_price_per_gram=price, ruleset="aaoifi_long_term"),
                    db,
                    gold_currency="USD",
                )
            except gold.GoldFetchError:
                logging.getLogger(__name__).warning(
                    "Initial gold price unavailable; nisab remains unknown"
                )
    yield


app = FastAPI(
    lifespan=lifespan,
    openapi_url=None if os.getenv("ENV") == "prod" else "/openapi.json",
    docs_url=None if os.getenv("ENV") == "prod" else "/docs",
)

app.add_middleware(SessionAuthMiddleware)
app.include_router(auth_router)
app.include_router(snapshots_router)
app.include_router(import_router)
app.include_router(positions_router)
app.include_router(portfolio_router)
app.include_router(whatif_router)


@app.get("/api/health")
async def health(db=Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(503, detail={"code": "db_unavailable"})
    return {"status": "ok", "db": "ok", "version": APP_VERSION}


for assets in (Path("dist/assets"), Path("web/dist/assets")):
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets)), name="assets")
        break


@app.get("/favicon.ico")
async def favicon():
    if Path("dist/favicon.ico").is_file():
        return FileResponse("dist/favicon.ico", media_type="image/x-icon")
    raise HTTPException(404)


@app.get("/robots.txt")
async def robots():
    if Path("dist/robots.txt").is_file():
        return FileResponse("dist/robots.txt", media_type="text/plain")
    raise HTTPException(404)


def _dist_index() -> Path | None:
    for p in (Path("dist/index.html"), Path("web/dist/index.html")):
        if p.is_file():
            return p
    return None


@app.get("/{full_path:path}")
async def spa(full_path: str):
    if full_path.startswith(("api/", "docs", "openapi.json", "redoc")):
        raise HTTPException(404)
    index = _dist_index()
    if index is None:
        raise HTTPException(404, detail={"code": "frontend_not_built"})
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
