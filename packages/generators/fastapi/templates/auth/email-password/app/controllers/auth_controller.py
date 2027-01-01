# #file email-password
"""Reads the input, calls a service, builds the reply."""

from dataclasses import asdict
from typing import Any

from fastapi import Response

from app.repositories.types import Repository
from app.services.auth_service import authenticate, register
from app.services.mail_service import MailSender
from app.services.password_reset_service import request_reset, reset_password
from app.services.session_service import start_session
from app.services.verification_service import request_verification
from app.utils.cookies import set_session_cookie
from app.validators.auth_validator import parse_credentials, parse_email, parse_reset


class AuthController:
    def __init__(self, repo: Repository, mailer: MailSender, app_url: str, production: bool):
        self.repo = repo
        self.mailer = mailer
        self.app_url = app_url
        self.production = production

    def sign_up(self, response: Response, body: Any) -> dict:
        email, password = parse_credentials(body)
        user = register(self.repo, email, password)
        request_verification(self.repo, self.mailer, self.app_url, user)
        # Signed in straight away, so the link in the email works in this browser.
        set_session_cookie(response, start_session(self.repo, user.id), self.production)
        return {"user": asdict(user)}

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
