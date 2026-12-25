"""HTTP Basic Auth middleware for public hosting."""
import base64
import os
import secrets

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response


class BasicAuthMiddleware(BaseHTTPMiddleware):
    EXEMPT = {"/api/health"}

    async def dispatch(self, request: Request, call_next):
        user = os.getenv("BASIC_AUTH_USER", "")
        password = os.getenv("BASIC_AUTH_PASS", "")
        if not (user and password):
            return await call_next(request)
        if request.url.path in self.EXEMPT:
            return await call_next(request)
        header = request.headers.get("authorization", "")
        if header.startswith("Basic "):
            try:
                raw = base64.b64decode(header[6:]).decode("utf-8")
                username, pw = raw.split(":", 1)
                if secrets.compare_digest(username, user) and secrets.compare_digest(pw, password):
                    return await call_next(request)
            except Exception:
                pass
        return Response(status_code=401, headers={"WWW-Authenticate": 'Basic realm="Mizan"'})