import asyncio
from datetime import datetime, UTC
from decimal import Decimal

import httpx
import pytest

from api.schemas import GateStatus, Provenance, SourceKind, Trust
from db.models import get_db


def test_decimal_is_string_on_wire(client, seed_pos_001):
    r = client.get("/api/positions/pos_001/derivation")
    assert r.status_code == 200
    assert '"0.10"' in r.text
    assert '"0.1"' not in r.text


def test_nan_rejected(client, seed_pos_001):
    for v in ["NaN", "Infinity", "-Infinity"]:
        r = client.patch("/api/positions/pos_001",
                         json={"price": v, "version": 0})
        assert r.status_code == 422, f"{v} -> {r.status_code}"


def test_trust_invariant_enforced():
    with pytest.raises(ValueError):
        Provenance(source=SourceKind.USER_SUPPLIED, trust=Trust.VERIFIED,
                   fetched_at=datetime.now(UTC))


def test_patch_trust_rejected(client, seed_pos_001):
    r = client.patch("/api/positions/pos_001",
                     json={"shares": 12, "version": 0, "trust": "verified"})
    assert r.status_code == 422


def test_patch_version_strict(client, seed_pos_001):
    r = client.patch("/api/positions/pos_001",
                     json={"shares": 12, "version": "0"})
    assert r.status_code == 422


def test_version_conflict_409(client, seed_pos_001):
    r1 = client.patch("/api/positions/pos_001",
                      json={"shares": 12, "version": 0})
    assert r1.status_code == 200
    r2 = client.patch("/api/positions/pos_001",
                      json={"shares": 13, "version": 0})
    assert r2.status_code == 409


def test_whatif_nisab_crossing(client, seed_portfolio_8000, gold_snapshot):
    r = client.post("/api/whatif/preview",
                    json={"gold_price_per_gram": "200",
                          "ruleset": "aaoifi_long_term"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["nisab_threshold_crossed"] is True
    assert j["zakat_before"] != j["zakat_after"]


def test_whatif_no_store(client, seed_portfolio_8000, gold_snapshot):
    r = client.post("/api/whatif/preview",
                    json={"ruleset": "aaoifi_long_term"})
    assert r.status_code == 200
    assert r.headers["cache-control"] == "no-store"


def test_import_atomic(client, db_count):
    r = client.post("/api/import/commit", json=[
        {"ticker": "AAPL", "shares": "10", "currency": "USD"},
        {"ticker": "AAPL", "shares": "5", "currency": "USD"},
    ])
    assert r.status_code == 409
    assert db_count("positions") == 0


def test_sec_rate_limit_isolated():
    from providers.sec import SecClient
    from providers.base import ProviderStatus
    c = SecClient(user_agent="Halal Ledger test@example.com")

    def handler(request):
        return httpx.Response(429, headers={"Retry-After": "0"})

    c.http = httpx.AsyncClient(
        transport=httpx.MockTransport(handler),
        base_url="https://data.sec.gov",
    )
    res = asyncio.run(c.company_facts("0000320193"))
    assert res.status == ProviderStatus.RATE_LIMITED


def test_spa_does_not_shadow_api(client, seed_pos_001):
    r = client.get("/api/positions")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/json")


def test_health_503_on_db_failure(client, app, broken_db):
    app.dependency_overrides[get_db] = broken_db
    try:
        r = client.get("/api/health")
        assert r.status_code == 503
    finally:
        app.dependency_overrides.clear()


def test_health_200_on_db_ok(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["db"] == "ok"
