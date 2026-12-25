import base64
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from api.session_auth import (
    COOKIE_NAME,
    auth_credentials,
    verify_credentials,
    verify_token,
)
from db.models import User, get_db


def _basic_username(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if not header.startswith("Basic "):
        return None
    try:
        decoded = base64.b64decode(header[6:]).decode("utf-8")
        username, password = decoded.split(":", 1)
    except Exception:
        return None
    if verify_credentials(username, password):
        return username
    return None


def get_current_username(request: Request, db: Session = Depends(get_db)) -> str:
    username = verify_token(request.cookies.get(COOKIE_NAME))
    if username:
        return username
    basic = _basic_username(request)
    if basic:
        return basic
    if not auth_credentials() and db.query(User).count() == 0:
        return "admin"
    raise HTTPException(401, detail={"code": "not_authenticated"})