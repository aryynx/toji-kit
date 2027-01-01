# #file email-password
import logging
from datetime import UTC, datetime, timedelta
from threading import Thread
from typing import Protocol

from starlette.exceptions import HTTPException

from app.repositories.types import EmailTokenRepository, User, UserRepository
from app.services.mail_service import MailSender
from app.utils.tokens import hash_token, new_token

LIFETIME = timedelta(hours=24)


class VerificationStore(UserRepository, EmailTokenRepository, Protocol): ...


def request_verification(repo: EmailTokenRepository, mailer: MailSender, app_url: str, user: User) -> None:
    if user.verified:
        return
    token = new_token()
    repo.create_email_token(hash_token(token), user.id, "verify", datetime.now(UTC) + LIFETIME)
    text = (
        f"Log in, then open this link within 24 hours:\n{app_url}/verify-email?token={token}\n\n"
        "If you did not sign up, ignore this message."
    )

    def send():
        try:
            mailer.send(user.email, "Verify your email", text)
        except Exception:
            logging.exception("Could not send the verification email.")

    # In the background: signing up should not wait for, or fail with, the mail server.
    Thread(target=send, daemon=True).start()


def verify_email(repo: VerificationStore, user: User, token: str) -> None:
    """The person must be logged in to the account the link was made for. Otherwise someone could
    sign up with your email and their password, and your click would verify their password."""
    if repo.take_email_token(hash_token(token), "verify") != user.id:
        raise HTTPException(400, "That verification link is invalid or has expired.")
    repo.mark_email_verified(user.id)
