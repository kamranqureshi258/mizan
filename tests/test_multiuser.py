"""Multi-user signup and isolation tests (v0.7.0)."""


def test_register_and_me(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    r = client.post("/api/auth/register", json={"username": "alice", "password": "password123"})
    assert r.status_code == 200
    assert "mizan_session" in client.cookies
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "alice"


def test_register_duplicate_username(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r1 = client.post("/api/auth/register", json={"username": "bob", "password": "password123"})
    assert r1.status_code == 200
    r2 = client.post("/api/auth/register", json={"username": "bob", "password": "password123"})
    assert r2.status_code == 409
    assert r2.json()["detail"]["code"] == "username_taken"


def test_register_validation(client):
    r = client.post("/api/auth/register", json={"username": "a", "password": "123"})
    assert r.status_code == 422


def test_user_isolation_positions_and_sample(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    client.post("/api/auth/register", json={"username": "alice", "password": "password123"})
    r = client.post("/api/import/commit", json=[{"ticker": "AAPL", "shares": "10", "currency": "USD"}])
    assert r.status_code == 200
    alice_positions = client.get("/api/positions").json()
    assert len(alice_positions) == 1
    pid = alice_positions[0]["id"]

    client.cookies.clear()
    client.post("/api/auth/register", json={"username": "bob", "password": "password123"})
    assert client.get("/api/positions").json() == []
    assert client.get(f"/api/positions/{pid}/derivation").status_code == 404
    assert client.post("/api/portfolio/sample").status_code == 200

    client.cookies.clear()
    r = client.post("/api/auth/login", json={"username": "alice", "password": "password123"})
    assert r.status_code == 200
    assert len(client.get("/api/positions").json()) == 1


def test_snapshot_isolation(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    client.post("/api/auth/register", json={"username": "alice", "password": "password123"})
    r = client.post("/api/snapshots", json={"gold_price_per_gram": "85", "ruleset": "aaoifi_long_term"})
    assert r.status_code == 200
    assert len(client.get("/api/snapshots").json()) == 1

    client.cookies.clear()
    client.post("/api/auth/register", json={"username": "bob", "password": "password123"})
    assert client.get("/api/snapshots").json() == []