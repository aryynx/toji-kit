from typing import Annotated

from fastapi import Depends, Request
from starlette.exceptions import HTTPException

from app.repositories.types import RoleRepository, SessionRepository, User
from app.services.session_service import session_user
from app.utils.cookies import read_session_cookie


def require_auth(sessions: SessionRepository):
    """Use as a dependency on any route that needs a logged-in user."""

    def current_user(request: Request) -> User:
        token = read_session_cookie(request)
        user = session_user(sessions, token) if token else None
        if user is None:
            raise HTTPException(401, "You are not logged in.")
        return user

    return current_user


def require_verified(current_user):
    """Wrap require_auth(repo) with this on routes that need a verified email:
    Depends(require_verified(require_auth(repo)))"""

    def verified_user(user: Annotated[User, Depends(current_user)]) -> User:
        if not user.verified:
            raise HTTPException(403, "Verify your email first.")
        return user

    return verified_user


def require_admin(roles: RoleRepository, current_user):
    """The database is asked every time, so removing an admin works at once."""

    def admin(user: Annotated[User, Depends(current_user)]) -> User:
        if not user.verified or not roles.is_admin(user.id):
            raise HTTPException(403, "You are not allowed to do that.")
        return user

    return admin
