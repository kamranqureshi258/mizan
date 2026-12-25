import os
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from api.password import hash_password, verify_password
from api.session_auth import (
    COOKIE_NAME,
    SESSION_SECONDS,
    auth_credentials,
    verify_credentials,
    create_token,
    verify_token,
)
from db.models import User, get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str
    password: str


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


def _set_session_cookie(response: Response, username: str):
    token = create_token(username)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        secure=os.getenv("ENV") == "prod",
        samesite="lax",
        max_age=SESSION_SECONDS,
        path="/",
    )


@router.post("/login")
async def login(req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    if not auth_credentials() and db.query(User).count() == 0:
        return {"auth_required": False, "username": None}

    ok = verify_credentials(req.username, req.password)
    if not ok:
        user = (
            db.query(User)
            .filter(User.username == req.username, User.is_active.is_(True))
            .first()
        )
        if user and verify_password(req.password, user.password_hash):
            ok = True
    if not ok:
        raise HTTPException(401, detail={"code": "invalid_credentials"})

    _set_session_cookie(response, req.username)
    return {"auth_required": True, "username": req.username}


@router.post("/register")
async def register(req: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    env_user = os.getenv("BASIC_AUTH_USER", "")
    if req.username == env_user:
        raise HTTPException(409, detail={"code": "username_taken"})
    existing = db.query(User).filter(User.username == req.username).first()
    if existing:
        raise HTTPException(409, detail={"code": "username_taken"})
    user = User(
        id=req.username,
        username=req.username,
        password_hash=hash_password(req.password),
    )
    db.add(user)
    db.commit()
    _set_session_cookie(response, user.username)
    return {"auth_required": True, "username": user.username}


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
async def me(request: Request, db: Session = Depends(get_db)):
    if not auth_credentials() and db.query(User).count() == 0:
        return {"auth_required": False, "username": None}
    username = verify_token(request.cookies.get(COOKIE_NAME))
    if not username:
        raise HTTPException(401, detail={"code": "not_authenticated"})
    return {"auth_required": True, "username": username}