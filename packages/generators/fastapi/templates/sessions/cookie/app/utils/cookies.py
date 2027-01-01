import re

from fastapi import Request, Response

from app.services.session_service import LIFETIME

NAME = "session"


def _options(production: bool) -> dict:
    return {"httponly": True, "samesite": "lax", "secure": production, "path": "/"}


def read_session_cookie(request: Request) -> str | None:
    token = request.cookies.get(NAME, "")
    return token if re.fullmatch(r"[A-Za-z0-9_-]{20,100}", token) else None


def set_session_cookie(response: Response, token: str, production: bool) -> None:
    response.set_cookie(NAME, token, max_age=int(LIFETIME.total_seconds()), **_options(production))


def clear_session_cookie(response: Response, production: bool) -> None:
    response.delete_cookie(NAME, **_options(production))
