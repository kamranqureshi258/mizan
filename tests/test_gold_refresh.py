import asyncio
from decimal import Decimal

import httpx

from providers import gold
from providers.gold import fetch_gold_usd_per_gram


def test_gold_conversion_uses_decimal(monkeypatch):
    transport = httpx.MockTransport(lambda request: httpx.Response(
        200, content=b'{"price":3110.34768}'))
    client = httpx.AsyncClient
    monkeypatch.setattr(gold.httpx, "AsyncClient",
                        lambda **kwargs: client(transport=transport, **kwargs))
    assert asyncio.run(fetch_gold_usd_per_gram()) == Decimal("100.00")


def test_refresh_creates_and_updates_snapshot(client, monkeypatch):
    async def fetch():
        return Decimal("100.25")

    monkeypatch.setattr(gold, "fetch_gold_usd_per_gram", fetch)
    first = client.post("/api/snapshots/refresh")
    assert first.status_code == 200
    assert first.json()["gold_price_per_gram"] == "100.25"
    second = client.post("/api/snapshots/refresh")
    assert second.json()["id"] == first.json()["id"]
    assert len(client.get("/api/snapshots").json()) == 1


def test_refresh_failure_keeps_nisab_unknown(client, seed_pos_001):
    response = client.post("/api/snapshots/refresh")
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "gold_fetch_failed"
    assert client.get("/api/snapshots").json() == []
    assert client.get("/api/positions/pos_001/derivation").json()["zakat"]["portfolio_nisab_status"] == "unknown"


def test_usd_quote_does_not_convert_other_currencies(client, seed_pos_001, db_session, monkeypatch):
    seed_pos_001.currency = "EUR"
    db_session.commit()

    async def fetch():
        return Decimal("100")

    monkeypatch.setattr(gold, "fetch_gold_usd_per_gram", fetch)
    assert client.post("/api/snapshots/refresh").status_code == 200
    assert client.get("/api/portfolio").json()["reason"] == "gold_currency_mismatch"
    assert client.get("/api/positions/pos_001/derivation").json()["zakat"]["portfolio_nisab_status"] == "unknown"


def test_provider_rejects_invalid_response(monkeypatch):
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json={"price": "NaN"}))
    client = httpx.AsyncClient
    monkeypatch.setattr(gold.httpx, "AsyncClient",
                        lambda **kwargs: client(transport=transport, **kwargs))
    import pytest
    with pytest.raises(gold.GoldFetchError):
        asyncio.run(fetch_gold_usd_per_gram())

def test_startup_fetch_failure_does_not_prevent_startup(engine, monkeypatch):
    from sqlalchemy.orm import sessionmaker
    import api.main as main
    import db.models as models

    monkeypatch.setattr(main, "engine", engine)
    monkeypatch.setattr(models, "SessionLocal", sessionmaker(bind=engine))
    async def start():
        async with main.lifespan(main.app):
            with models.SessionLocal() as db:
                assert db.query(models.SnapshotModel).count() == 0
    asyncio.run(start())


def test_startup_creates_snapshot_once(engine, monkeypatch):
    from sqlalchemy.orm import sessionmaker
    import api.main as main
    import db.models as models

    monkeypatch.setattr(main, "engine", engine)
    monkeypatch.setattr(models, "SessionLocal", sessionmaker(bind=engine))
    calls = []
    async def fetch():
        calls.append(True)
        return Decimal("120.00")
    monkeypatch.setattr(gold, "fetch_gold_usd_per_gram", fetch)
    async def start():
        async with main.lifespan(main.app):
            pass
        async with main.lifespan(main.app):
            pass
    asyncio.run(start())
    with models.SessionLocal() as db:
        assert db.query(models.SnapshotModel).one().gold_price_per_gram == "120.00"
    assert len(calls) == 1
