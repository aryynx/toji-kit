"""The outside services the app talks to, built once at start."""

from dataclasses import dataclass

from app.config import Env
from app.services.mail_service import Mailer, MailSender  # #email-password|magic-link


@dataclass(frozen=True)
class Services:
    """One field for each outside service."""

    mailer: MailSender  # #email-password|magic-link


def create_services(env: Env) -> Services:
    return Services(
        mailer=Mailer(env.smtp_url, env.mail_from),  # #email-password|magic-link
    )
