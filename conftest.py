from __future__ import annotations
from decimal import Decimal
from typing import Callable

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from api.main import app as _app
from db.models import Base, Position as PositionModel, get_db
from db.models import SnapshotModel


@pytest.fixture(scope="function")
def engine():
    eng = create_engine("sqlite:///:memory:",
                        connect_args={"check_same_thread": False},
                        poolclass=StaticPool)

    @event.listens_for(eng, "connect")
    def _fk_on(dbapi_conn, _):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(eng)
    yield eng
    Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture(scope="function")
def db_session(engine):
    SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


@pytest.fixture
def app():
    return _app


@pytest.fixture(scope="function")
def client(db_session):
    def _get_db():
        yield db_session
    _app.dependency_overrides[get_db] = _get_db
    try:
        yield TestClient(_app)
    finally:
        _app.dependency_overrides.clear()


@pytest.fixture(scope="function")
def db_count(engine) -> Callable[[str], int]:
    def _count(table: str) -> int:
        with engine.connect() as conn:
            return conn.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar()
    return _count


@pytest.fixture
def seed_pos_001(db_session):
    pos = PositionModel(id="pos_001", ticker="AAPL",
                        shares="10", currency="USD",
                        price="230.00", dividend="10.00",
                        ratio="0.0102", version=0)
    db_session.add(pos)
    db_session.commit()
    return pos


@pytest.fixture
def seed_portfolio_8000(db_session):
    rows = [
        PositionModel(id="p_aapl", ticker="AAPL", shares="10",
                      currency="USD", price="230.00", version=0),
        PositionModel(id="p_msft", ticker="MSFT", shares="5",
                      currency="USD", price="410.00", version=0),
        PositionModel(id="p_nvda", ticker="NVDA", shares="10",
                      currency="USD", price="365.00", version=0),
    ]
    db_session.add_all(rows)
    db_session.commit()
    return rows


@pytest.fixture
def gold_snapshot(db_session):
    snapshot = SnapshotModel(
        id="snapshot_test", as_of="2025-01-01",
        gold_price_per_gram="85", fx_rates={}, ruleset="aaoifi_long_term",
    )
    db_session.add(snapshot)
    db_session.commit()
    return snapshot


@pytest.fixture
def broken_db():
    class _Broken:
        def execute(self, *a, **kw):
            raise RuntimeError("simulated DB failure")
        def close(self): ...
        def commit(self): ...
        def rollback(self): ...
        def query(self, *a, **kw):
            raise RuntimeError("simulated DB failure")
        def add(self, *a, **kw): ...

    def _override():
        return _Broken()
    return _override


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    from providers import gold

    async def unavailable():
        raise gold.GoldFetchError("Network disabled in tests")

    monkeypatch.setattr(gold, "fetch_gold_usd_per_gram", unavailable)

    try:
        from providers.sec import SecClient
        orig_init = SecClient.__init__

        def _init(self, *a, **kw):
            orig_init(self, *a, **kw)
            def _blocking(request):
                raise RuntimeError(f"network blocked in tests: {request.url}")
            self.http = httpx.AsyncClient(
                transport=httpx.MockTransport(_blocking),
                base_url="https://data.sec.gov",
            )
        monkeypatch.setattr(SecClient, "__init__", _init)
    except ImportError:
        pass
    try:
        from providers.yfinance_client import YFinanceClient
        from providers.base import ProviderResult, ProviderStatus
        monkeypatch.setattr(YFinanceClient, "quote",
                            lambda self, t: ProviderResult(
                                status=ProviderStatus.ERROR,
                                detail="blocked in tests"))
    except ImportError:
        pass
