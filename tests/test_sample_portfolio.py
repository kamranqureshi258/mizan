def test_load_sample_portfolio(client):
    response = client.post("/api/portfolio/sample")
    assert response.status_code == 200
    assert response.json() == {"inserted": 4}
    positions = client.get("/api/positions").json()
    assert {p["ticker"] for p in positions} == {"AAPL", "MSFT", "NVDA", "XYZ"}
    assert next(p for p in positions if p["ticker"] == "XYZ")["price"] is None
    assert client.get("/api/snapshots").json()[0]["gold_price_per_gram"] == "85.00"


def test_sample_preserves_existing_snapshot(client, gold_snapshot):
    response = client.post("/api/portfolio/sample")
    assert response.status_code == 200
    snapshots = client.get("/api/snapshots").json()
    assert len(snapshots) == 1
    assert snapshots[0]["id"] == gold_snapshot.id


def test_sample_rejects_duplicate_ticker(client, seed_pos_001):
    assert client.post("/api/portfolio/sample").status_code == 409
    assert len(client.get("/api/positions").json()) == 1
    assert client.get("/api/snapshots").json() == []
