"""Everything under /__many__ needs a logged-in user, who only ever sees their own."""

from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Request

from app.controllers.__one___controller import __One__Controller
from app.middleware.auth import require_auth
from app.repositories.__one___repository import __One__Repository
from app.repositories.types import SessionRepository, User

Payload = Annotated[Any, Body()]


def __one___routes(sessions: SessionRepository, store=None) -> APIRouter:
    router = APIRouter()
    __one__ = __One__Controller(store or __One__Repository())
    current_user = require_auth(sessions)
    Owner = Annotated[User, Depends(current_user)]

    @router.get("")
    def list_all(request: Request, user: Owner):
        return __one__.list(user.id, dict(request.query_params))

    @router.post("", status_code=201)
    def create(user: Owner, body: Payload = None):
        return __one__.create(user.id, body)

    @router.get("/{item_id}")
    def show(item_id: str, user: Owner):
        return __one__.show(user.id, item_id)

    @router.patch("/{item_id}")
    def change(item_id: str, user: Owner, body: Payload = None):
        return __one__.change(user.id, item_id, body)

    @router.delete("/{item_id}", status_code=204)
    def remove(item_id: str, user: Owner):
        return __one__.remove(user.id, item_id)

    return router
