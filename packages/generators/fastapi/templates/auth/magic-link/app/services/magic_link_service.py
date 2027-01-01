# #file magic-link
import logging
from datetime import UTC, datetime, timedelta
from threading import Thread
from typing import Protocol

from starlette.exceptions import HTTPException

from app.repositories.types import EmailTokenRepository, User, UserRepository
from app.services.mail_service import MailSender
from app.services.proven_email import account_for
from app.utils.tokens import hash_token, new_token

LIFETIME = timedelta(minutes=15)


class MagicLinkStore(UserRepository, EmailTokenRepository, Protocol): ...


def request_magic_link(repo: EmailTokenRepository, mailer: MailSender, app_url: str, email: str) -> None:
    """No account is made here: only opening the link proves the email is theirs."""
    token = new_token()
    repo.create_email_token(hash_token(token), email, "magic", datetime.now(UTC) + LIFETIME)
    text = (
        f"Open this link within 15 minutes to log in:\n{app_url}/magic-link?token={token}\n\n"
        "If you did not ask for it, ignore this message."
    )

    def send():
        try:
            mailer.send(email, "Your login link", text)
        except Exception:
            logging.exception("Could not send the login link.")

    # In the background, so the reply takes the same time whoever asks.
    Thread(target=send, daemon=True).start()


def use_magic_link(repo: MagicLinkStore, token: str) -> User:
    email = repo.take_email_token(hash_token(token), "magic")
    if not email:
        raise HTTPException(400, "That login link is invalid or has expired.")
    return account_for(repo, email)
