from db.models import AuditModel


def test_snapshot_create_list_update(client, db_session):
    body = {"gold_price_per_gram": "100.25", "ruleset": "aaoifi_long_term", "as_of": "2026-01-01"}
    first = client.post("/api/snapshots", json=body)
    assert first.status_code == 200
    row = first.json()
    assert row["gold_price_per_gram"] == "100.25"
    second = client.post("/api/snapshots", json={**body, "gold_price_per_gram": "101"})
    assert second.json()["id"] == row["id"]
    client.post("/api/snapshots", json={**body, "as_of": "2026-01-02"})
    assert [s["as_of"] for s in client.get("/api/snapshots").json()] == ["2026-01-02", "2026-01-01"]
    assert [a.field for a in db_session.query(AuditModel).order_by(AuditModel.id)] == [
        "snapshot.create", "snapshot.update", "snapshot.create"]


def test_snapshot_validation(client):
    for gold, ruleset in [("9", "aaoifi_long_term"), ("1001", "aaoifi_long_term"),
                          ("100", "other"), ("NaN", "aaoifi_long_term")]:
        assert client.post("/api/snapshots", json={"gold_price_per_gram": gold, "ruleset": ruleset}).status_code == 422
    assert client.get("/api/snapshots").json() == []


def test_snapshot_updates_derivation(client, seed_pos_001):
    url = "/api/positions/pos_001/derivation"
    assert client.get(url).json()["zakat"]["portfolio_nisab_status"] == "unknown"
    client.post("/api/snapshots", json={"gold_price_per_gram": "10", "ruleset": "aaoifi_long_term"})
    assert client.get(url).json()["zakat"]["portfolio_nisab_status"] == "above"
    client.post("/api/snapshots", json={"gold_price_per_gram": "100", "ruleset": "aaoifi_long_term"})
    assert client.get(url).json()["zakat"]["portfolio_nisab_status"] == "below"


def test_portfolio_without_snapshot(client, seed_pos_001):
    data = client.get("/api/portfolio").json()
    assert data == {"status": "unknown", "reason": "no_gold_price", "total_value": "2300.00",
                    "position_count": 1, "currency": "USD", "mixed_currency": False}


def test_portfolio_with_snapshot(client, seed_portfolio_8000, gold_snapshot):
    data = client.get("/api/portfolio").json()
    assert data["status"] == "ok"
    assert data["total_value"] == "8000.00"
    assert data["nisab"] == "7225.00"
    assert data["zakat"] == "200.00"
    assert data["position_count"] == 3


def test_empty_portfolio(client, gold_snapshot):
    data = client.get("/api/portfolio").json()
    assert data["status"] == "ok"
    assert data["position_count"] == 0
    assert data["currency"] is None
    assert data["below_nisab"] is True


def test_missing_price_reported(client, seed_pos_001, db_session):
    seed_pos_001.price = None
    db_session.commit()
    block = client.get("/api/positions/pos_001/derivation").json()["zakat"]
    assert block["missing_inputs"] == ["price"]
    assert block["inputs_complete"] is False
