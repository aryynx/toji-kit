from dataclasses import asdict

from fastapi import Request, Response

from app.repositories.types import SessionRepository, User
from app.services.session_service import end_session
from app.utils.cookies import clear_session_cookie, read_session_cookie


class SessionController:
    def __init__(self, repo: SessionRepository, production: bool):
        self.repo = repo
        self.production = production

    def log_out(self, request: Request) -> Response:
        token = read_session_cookie(request)
        if token:
            end_session(self.repo, token)
        response = Response(status_code=204)
        clear_session_cookie(response, self.production)
        return response

    def me(self, user: User) -> dict:
        role = "admin" if self.repo.is_admin(user.id) else "user"
        return {"user": {**asdict(user), "role": role}}
