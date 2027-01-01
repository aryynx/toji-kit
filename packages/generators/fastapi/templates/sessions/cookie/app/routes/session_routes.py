"""Log out and "who am I", whichever way the user logged in."""

from typing import Annotated, Protocol

from fastapi import APIRouter, Depends, Request

from app.controllers.session_controller import SessionController
from app.middleware.auth import require_auth
from app.repositories.types import RoleRepository, SessionRepository, User


class SessionStore(SessionRepository, RoleRepository, Protocol): ...


def session_routes(repo: SessionStore, production: bool) -> APIRouter:
    router = APIRouter()
    session = SessionController(repo, production)
    current_user = require_auth(repo)

    @router.post("/logout", status_code=204)
    def log_out(request: Request):
        return session.log_out(request)

    @router.get("/me")
    def me(user: Annotated[User, Depends(current_user)]):
        return session.me(user)

    return router
