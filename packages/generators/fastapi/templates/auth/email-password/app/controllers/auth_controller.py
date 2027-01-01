"""Reads the input, calls a service, builds the reply."""

from dataclasses import asdict
from typing import Any

from fastapi import Request, Response

from app.repositories.types import Repository, User
from app.services.auth_service import authenticate, register
from app.services.mail_service import MailSender
from app.services.password_reset_service import request_reset, reset_password
from app.services.session_service import end_session, start_session
from app.utils.cookies import clear_session_cookie, read_session_cookie, set_session_cookie
from app.validators.auth_validator import parse_credentials, parse_email, parse_reset


class AuthController:
    def __init__(self, repo: Repository, mailer: MailSender, app_url: str, production: bool):
        self.repo = repo
        self.mailer = mailer
        self.app_url = app_url
        self.production = production

    def sign_up(self, body: Any) -> dict:
        email, password = parse_credentials(body)
        return {"user": asdict(register(self.repo, email, password))}

    def log_in(self, response: Response, body: Any) -> dict:
        email, password = parse_credentials(body)
        user = authenticate(self.repo, email, password)
        set_session_cookie(response, start_session(self.repo, user.id), self.production)
        return {"user": asdict(user)}

    def forgot_password(self, body: Any) -> dict:
        request_reset(self.repo, self.mailer, self.app_url, parse_email(body))
        # The same answer either way, so nobody can find out who has an account.
        return {"message": "If that email has an account, a reset link is on its way."}

    def new_password(self, body: Any) -> Response:
        token, password = parse_reset(body)
        reset_password(self.repo, token, password)
        return Response(status_code=204)

    def log_out(self, request: Request) -> Response:
        token = read_session_cookie(request)
        if token:
            end_session(self.repo, token)
        response = Response(status_code=204)
        clear_session_cookie(response, self.production)
        return response

    def me(self, user: User) -> dict:
        return {"user": asdict(user)}
