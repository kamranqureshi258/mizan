"""Session-cookie authentication tests (v0.5.0)."""


def test_me_when_auth_disabled(client, monkeypatch):
    monkeypatch.delenv("BASIC_AUTH_USER", raising=False)
    monkeypatch.delenv("BASIC_AUTH_PASS", raising=False)
    r = client.get("/api/auth/me")
    assert r.status_code == 200
    assert r.json()["auth_required"] is False


def test_login_sets_session_and_unlocks_api(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    r = client.post("/api/auth/login", json={"username": "admin", "password": "secret"})
    assert r.status_code == 200
    assert "mizan_session" in client.cookies
    r2 = client.get("/api/positions")
    assert r2.status_code == 200


def test_login_wrong_password_401(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.post("/api/auth/login", json={"username": "admin", "password": "wrong"})
    assert r.status_code == 401
    assert r.json()["detail"]["code"] == "invalid_credentials"


def test_me_requires_valid_session(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/auth/me")
    assert r.status_code == 401


def test_me_returns_username_after_login(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    client.post("/api/auth/login", json={"username": "admin", "password": "secret"})
    r = client.get("/api/auth/me")
    assert r.status_code == 200
    assert r.json() == {"auth_required": True, "username": "admin"}


def test_logout_clears_session(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    monkeypatch.setenv("ENV", "dev")
    client.post("/api/auth/login", json={"username": "admin", "password": "secret"})
    assert client.get("/api/positions").status_code == 200
    client.post("/api/auth/logout")
    assert client.get("/api/positions").status_code == 401


def test_401_has_no_www_authenticate_header(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions")
    assert r.status_code == 401
    assert "www-authenticate" not in {k.lower() for k in r.headers.keys()}


def test_spa_not_blocked_by_auth(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/ledger")
    assert r.status_code != 401


def test_basic_auth_fallback_for_api_clients(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions", auth=("admin", "secret"))
    assert r.status_code == 200