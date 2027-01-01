"""Everything under /admin. The check covers every route added to this router."""

from typing import Protocol

from fastapi import APIRouter, Depends

from app.middleware.auth import require_admin, require_auth
from app.repositories.types import RoleRepository, SessionRepository


class AdminStore(SessionRepository, RoleRepository, Protocol): ...


def admin_routes(repo: AdminStore) -> APIRouter:
    router = APIRouter(dependencies=[Depends(require_admin(repo, require_auth(repo)))])

    # Add your admin routes below this line.
    @router.get("/check")
    def check():
        return {"admin": True}

    return router
