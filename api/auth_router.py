import os
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict

from api.session_auth import (
    COOKIE_NAME,
    SESSION_SECONDS,
    auth_credentials,
    verify_credentials,
    create_token,
    verify_token,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str
    password: str


@router.post("/login")
async def login(req: LoginRequest, response: Response):
    if not auth_credentials():
        return {"auth_required": False, "username": None}
    if not verify_credentials(req.username, req.password):
        raise HTTPException(401, detail={"code": "invalid_credentials"})
    token = create_token(req.username)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        secure=os.getenv("ENV") == "prod",
        samesite="lax",
        max_age=SESSION_SECONDS,
        path="/",
    )
    return {"auth_required": True, "username": req.username}


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
async def me(request: Request):
    if not auth_credentials():
        return {"auth_required": False, "username": None}
    username = verify_token(request.cookies.get(COOKIE_NAME))
    if not username:
        raise HTTPException(401, detail={"code": "not_authenticated"})
    return {"auth_required": True, "username": username}