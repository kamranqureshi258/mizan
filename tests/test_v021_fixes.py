"""Tests added in v0.2.1 to cover paths flagged by the functional review."""


def test_derivation_below_nisab_status(client, seed_pos_001, gold_snapshot):
    """Single AAPL position ($2,300) is below the $7,225 default nisab."""
    r = client.get("/api/positions/pos_001/derivation")
    assert r.status_code == 200
    j = r.json()
    assert j["zakat"]["portfolio_nisab_status"] == "below"
    assert j["zakat"]["currency"] == "USD"
    assert j["purification"]["currency"] == "USD"


def test_derivation_above_nisab_status(client, seed_portfolio_8000, gold_snapshot):
    """$8,000 portfolio is above the $7,225 default nisab."""
    r = client.get("/api/positions/p_aapl/derivation")
    assert r.status_code == 200
    j = r.json()
    assert j["zakat"]["portfolio_nisab_status"] == "above"


def test_import_rejects_mixed_currency(client, db_count):
    r = client.post("/api/import/commit", json=[
        {"ticker": "AAPL", "shares": "10", "currency": "USD"},
        {"ticker": "SAP", "shares": "5", "currency": "EUR"},
    ])
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "mixed_currency_unsupported"
    assert db_count("positions") == 0


def test_whatif_rejects_fx_override(client, seed_portfolio_8000):
    r = client.post("/api/whatif/preview", json={
        "fx_rates": {"EUR": "1.08"},
        "ruleset": "aaoifi_long_term",
    })
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "fx_not_supported"


def test_whatif_rejects_unknown_ruleset(client, seed_portfolio_8000):
    r = client.post("/api/whatif/preview", json={"ruleset": "ftse"})
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "ruleset_not_supported"


def test_whatif_apply_sets_baseline(client, db_session, seed_portfolio_8000):
    """Applying gold $200 makes the next preview use $200 as baseline."""
    from db.models import SnapshotModel
    db_session.add(SnapshotModel(
        id="01ARZ3NDEKTSV4RRFFQ69G5FAV",
        as_of="2025-01-01",
        gold_price_per_gram="85",
        fx_rates={},
        ruleset="aaoifi_long_term",
    ))
    db_session.commit()

    r1 = client.post("/api/whatif/apply",
                     json={"gold_price_per_gram": "200",
                           "ruleset": "aaoifi_long_term"})
    assert r1.status_code == 200

    r2 = client.post("/api/whatif/preview",
                     json={"ruleset": "aaoifi_long_term"})
    assert r2.status_code == 200
    j = r2.json()
    assert j["nisab_before"] == "17000.00"
    assert j["below_nisab_before"] is True
