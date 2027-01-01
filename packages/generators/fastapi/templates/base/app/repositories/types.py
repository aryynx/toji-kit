"""What the app needs from a database, split so each part depends only on what it uses."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True)
class User:
    id: str
    email: str


@dataclass(frozen=True)
class StoredUser(User):
    password_hash: str


class UserRepository(Protocol):
    def create_user(self, email: str, password_hash: str) -> User | None:
        """Returns None when the email is already registered."""

    def find_user_by_email(self, email: str) -> StoredUser | None: ...

    def update_password(self, user_id: str, password_hash: str) -> None: ...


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


class Repository(UserRepository, SessionRepository, ResetTokenRepository, RateLimitRepository, Protocol):
    """Everything one database adapter provides."""

    def init(self) -> None:
        """Creates tables or indexes. Safe to run on every start."""
