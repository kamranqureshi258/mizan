def test_derivation_unknown_nisab_without_snapshot(client, seed_pos_001):
    r = client.get("/api/positions/pos_001/derivation")
    assert r.status_code == 200
    zakat = r.json()["zakat"]
    assert zakat["portfolio_nisab_status"] == "unknown"
    assert zakat["portfolio_nisab_reason"] == "no_gold_price"
    assert zakat["portfolio_zakat_due"] is None


def test_import_requires_currency(client, db_count):
    r = client.post("/api/import/commit", json=[{"ticker": "AAPL", "shares": "10"}])
    assert r.status_code == 422
    assert db_count("positions") == 0


def test_whatif_requires_ruleset_and_snapshot(client, seed_portfolio_8000):
    assert client.post("/api/whatif/preview", json={}).status_code == 422
    r = client.post("/api/whatif/preview", json={"ruleset": "aaoifi_long_term"})
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "no_gold_price"
