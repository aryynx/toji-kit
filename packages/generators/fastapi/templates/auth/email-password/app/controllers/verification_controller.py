# #file email-password
from typing import Any

from fastapi import Response

from app.repositories.types import Repository, User
from app.services.mail_service import MailSender
from app.services.verification_service import request_verification, verify_email
from app.validators.auth_validator import parse_token


class VerificationController:
    def __init__(self, repo: Repository, mailer: MailSender, app_url: str):
        self.repo = repo
        self.mailer = mailer
        self.app_url = app_url

    def send(self, user: User) -> Response:
        request_verification(self.repo, self.mailer, self.app_url, user)
        return Response(status_code=204)

    def verify(self, user: User, body: Any) -> Response:
        verify_email(self.repo, user, parse_token(body))
        return Response(status_code=204)
