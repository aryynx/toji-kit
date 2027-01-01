# #file email-password
import logging
from datetime import UTC, datetime, timedelta
from threading import Thread
from typing import Protocol

from starlette.exceptions import HTTPException

from app.repositories.types import EmailTokenRepository, PasswordRepository, SessionRepository, UserRepository
from app.services.mail_service import MailSender
from app.utils.passwords import hash_password
from app.utils.tokens import hash_token, new_token

LIFETIME = timedelta(minutes=30)


class ResetStore(UserRepository, EmailTokenRepository, Protocol): ...


class PasswordStore(PasswordRepository, EmailTokenRepository, SessionRepository, UserRepository, Protocol): ...


def request_reset(repo: ResetStore, mailer: MailSender, app_url: str, email: str) -> None:
    user = repo.find_user_by_email(email)
    if user is None:
        return
    token = new_token()
    repo.create_email_token(hash_token(token), user.id, "reset", datetime.now(UTC) + LIFETIME)
    text = (
        f"Open this link within 30 minutes:\n{app_url}/reset-password?token={token}\n\n"
        "If you did not ask for this, ignore this message."
    )

    def send():
        try:
            mailer.send(user.email, "Reset your password", text)
        except Exception:
            logging.exception("Could not send the reset email.")

    # In the background: waiting would show, by timing, which emails are registered.
    Thread(target=send, daemon=True).start()


def reset_password(repo: PasswordStore, token: str, password: str) -> None:
    user_id = repo.take_email_token(hash_token(token), "reset")
    if user_id is None:
        raise HTTPException(400, "That reset link is invalid or has expired.")
    repo.set_password(user_id, hash_password(password))
    # Only someone who reads this inbox could get here.
    repo.mark_email_verified(user_id)
    # Anyone who was logged in with the old password is logged out.
    repo.delete_user_sessions(user_id)
