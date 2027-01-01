# #file magic-link
from dataclasses import asdict
from typing import Any

from fastapi import Response

from app.repositories.types import Repository
from app.services.magic_link_service import request_magic_link, use_magic_link
from app.services.mail_service import MailSender
from app.services.session_service import start_session
from app.utils.cookies import set_session_cookie
from app.validators.auth_validator import parse_email, parse_token


class MagicLinkController:
    def __init__(self, repo: Repository, mailer: MailSender, app_url: str, production: bool):
        self.repo = repo
        self.mailer = mailer
        self.app_url = app_url
        self.production = production

    def send(self, body: Any) -> dict:
        request_magic_link(self.repo, self.mailer, self.app_url, parse_email(body))
        return {"message": "Check your email for a login link."}

    def log_in(self, response: Response, body: Any) -> dict:
        user = use_magic_link(self.repo, parse_token(body))
        set_session_cookie(response, start_session(self.repo, user.id), self.production)
        return {"user": asdict(user)}
