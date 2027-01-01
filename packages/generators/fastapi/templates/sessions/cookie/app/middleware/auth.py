from fastapi import Request
from starlette.exceptions import HTTPException

from app.repositories.types import SessionRepository, User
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
