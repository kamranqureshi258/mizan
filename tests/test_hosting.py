"""Basic auth middleware tests."""


def test_health_no_auth_needed(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/health")
    assert r.status_code == 200


def test_positions_requires_auth(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions")
    assert r.status_code == 401
    assert r.headers["www-authenticate"].startswith("Basic")


def test_positions_wrong_password(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions", auth=("admin", "wrong"))
    assert r.status_code == 401


def test_positions_correct_credentials(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions", auth=("admin", "secret"))
    assert r.status_code == 200


def test_malformed_auth_header(client, monkeypatch):
    monkeypatch.setenv("BASIC_AUTH_USER", "admin")
    monkeypatch.setenv("BASIC_AUTH_PASS", "secret")
    r = client.get("/api/positions", headers={"Authorization": "Basic not-base64!!!"})
    assert r.status_code == 401


def test_no_auth_env_passes_through(client):
    # env unset -> middleware is a no-op; existing behaviour unchanged
    r = client.get("/api/positions")
    assert r.status_code == 200
