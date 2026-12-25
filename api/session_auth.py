"""Session cookie auth + optional HTTP Basic fallback (API clients)."""
import base64
import hashlib
import hmac
import os
import secrets
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

COOKIE_NAME = "mizan_session"
SESSION_DAYS = 7
SESSION_SECONDS = SESSION_DAYS * 86400


def auth_credentials():
    user = os.getenv("BASIC_AUTH_USER", "")
    password = os.getenv("BASIC_AUTH_PASS", "")
    if user and password:
        return user, password
    return None


def _secret() -> bytes:
    pw = os.getenv("BASIC_AUTH_PASS", "")
    explicit = os.getenv("SESSION_SECRET", "")
    return (explicit or pw or "mizan-dev-secret-change-me").encode("utf-8")


def verify_credentials(username: str, password: str) -> bool:
    creds = auth_credentials()
    if not creds:
        return False
    expected_user, expected_pass = creds
    return (
        secrets.compare_digest(username, expected_user)
        and secrets.compare_digest(password, expected_pass)
    )


def _sign(payload: bytes) -> str:
    return hmac.new(_secret(), payload, hashlib.sha256).hexdigest()


def create_token(username: str) -> str:
    exp = int(time.time()) + SESSION_SECONDS
    raw = f"{username}|{exp}".encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    return f"{payload_b64}.{_sign(raw)}"


def verify_token(token: str | None) -> str | None:
    if not token or "." not in token:
        return None
    payload_b64, sig = token.rsplit(".", 1)
    try:
        raw = base64.urlsafe_b64decode(payload_b64 + "=" * (-len(payload_b64) % 4))
    except Exception:
        return None
    if not hmac.compare_digest(sig, _sign(raw)):
        return None
    try:
        username, exp_s = raw.decode("utf-8").rsplit("|", 1)
        if int(exp_s) < int(time.time()):
            return None
        return username
    except Exception:
        return None


def _basic_ok(request: Request) -> bool:
    header = request.headers.get("authorization", "")
    if not header.startswith("Basic "):
        return False
    try:
        decoded = base64.b64decode(header[6:]).decode("utf-8")
        username, password = decoded.split(":", 1)
        return verify_credentials(username, password)
    except Exception:
        return False


class SessionAuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if not auth_credentials():
            return await call_next(request)
        path = request.url.path
        if path.startswith("/api/auth/") or path == "/api/health" or not path.startswith("/api/"):
            return await call_next(request)
        if verify_token(request.cookies.get(COOKIE_NAME)):
            return await call_next(request)
        if _basic_ok(request):
            return await call_next(request)
        return Response(
            status_code=401,
            content='{"detail":{"code":"not_authenticated"}}',
            media_type="application/json",
        )