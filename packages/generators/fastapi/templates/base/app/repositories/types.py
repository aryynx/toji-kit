"""What the app needs from a database, split so each part depends only on what it uses."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True)
class User:
    id: str
    email: str


# #if email-password
@dataclass(frozen=True)
class StoredUser(User):
    password_hash: str
# #endif


class UserRepository(Protocol):
    def find_user_by_email(self, email: str) -> User | None: ...

    def create_user(self, email: str) -> User | None:
        """Returns None when the email is already registered."""


# #if email-password
class PasswordRepository(Protocol):
    def create_user_with_password(self, email: str, password_hash: str) -> User | None:
        """Returns None when the email is already registered."""

    def find_credentials(self, email: str) -> StoredUser | None: ...

    def set_password(self, user_id: str, password_hash: str) -> None:
        """Adds a password to an account, or replaces it."""


class ResetTokenRepository(Protocol):
    def create_reset_token(self, token_hash: str, user_id: str, expires_at: datetime) -> None: ...

    def take_reset_token(self, token_hash: str) -> str | None:
        """Removes the token and returns its user, so each token works once."""
# #endif


# #if google
class OAuthRepository(Protocol):
    def find_user_by_oauth(self, provider: str, subject: str) -> User | None: ...

    def link_oauth(self, provider: str, subject: str, user_id: str) -> None: ...
# #endif


class SessionRepository(Protocol):
    def create_session(self, token_hash: str, user_id: str, expires_at: datetime) -> None: ...

    def find_session_user(self, token_hash: str) -> User | None:
        """Returns None for unknown or expired sessions."""

    def delete_session(self, token_hash: str) -> None: ...

    def delete_user_sessions(self, user_id: str) -> None: ...


class ResetTokenRepository(Protocol):
    def create_reset_token(self, token_hash: str, user_id: str, expires_at: datetime) -> None: ...

    def take_reset_token(self, token_hash: str) -> str | None:
        """Removes the token and returns its user, so each token works once."""


class RateLimitRepository(Protocol):
    def hit(self, key: str, window_seconds: int) -> tuple[int, datetime]:
        """Counts one attempt. Shared by every copy of the app."""


class Repository(
    UserRepository,
    PasswordRepository,  # #email-password
    ResetTokenRepository,  # #email-password
    OAuthRepository,  # #google
    SessionRepository,
    RateLimitRepository,
    Protocol,
):
    """Everything one database adapter provides."""

    def init(self) -> None:
        """Creates tables or indexes. Safe to run on every start."""
