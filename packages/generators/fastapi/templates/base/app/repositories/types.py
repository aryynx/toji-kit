"""What the app needs from a database, split so each part depends only on what it uses."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True)
class User:
    id: str
    email: str
    # This person has proved the email is theirs.
    verified: bool


# #if email-password
@dataclass(frozen=True)
class StoredUser(User):
    password_hash: str
# #endif


class UserRepository(Protocol):
    def find_user_by_email(self, email: str) -> User | None: ...

    def create_user(self, email: str) -> User | None:
        """Returns None when the email is already registered."""

    def mark_email_verified(self, user_id: str) -> None: ...  # #email-password

    # #if google|magic-link
    def claim_account(self, user_id: str) -> None:
        """For someone who just proved they own the email. If the account was never verified, whoever
        made it may be someone else, so its password and logins are removed. Marks it verified."""
    # #endif


# #if email-password
class PasswordRepository(Protocol):
    def create_user_with_password(self, email: str, password_hash: str) -> User | None:
        """Returns None when the email is already registered."""

    def find_credentials(self, email: str) -> StoredUser | None: ...

    def set_password(self, user_id: str, password_hash: str) -> None:
        """Adds a password to an account, or replaces it."""
# #endif


# #if email-password|magic-link
class EmailTokenRepository(Protocol):
    """Links sent by email. purpose is "reset", "verify" or "magic", and one never works as another."""

    def create_email_token(self, token_hash: str, subject: str, purpose: str, expires_at: datetime) -> None: ...

    def take_email_token(self, token_hash: str, purpose: str) -> str | None:
        """Removes the token and returns who it was for (a user id or an email), so each token works once."""
# #endif


# #if google
class OAuthRepository(Protocol):
    def find_user_by_oauth(self, provider: str, subject: str) -> User | None: ...

    def link_oauth(self, provider: str, subject: str, user_id: str) -> None: ...
# #endif


class RoleRepository(Protocol):
    """Who is an admin is kept apart from the accounts, so no account data can ever grant it."""

    def is_admin(self, user_id: str) -> bool: ...

    def grant_admin(self, user_id: str) -> None: ...

    def revoke_admin(self, user_id: str) -> None: ...


class SessionRepository(Protocol):
    def create_session(self, token_hash: str, user_id: str, expires_at: datetime) -> None: ...

    def find_session_user(self, token_hash: str) -> User | None:
        """Returns None for unknown or expired sessions."""

    def delete_session(self, token_hash: str) -> None: ...

    def delete_user_sessions(self, user_id: str) -> None: ...


class RateLimitRepository(Protocol):
    def hit(self, key: str, window_seconds: int) -> tuple[int, datetime]:
        """Counts one attempt. Shared by every copy of the app."""


class Repository(
    UserRepository,
    PasswordRepository,  # #email-password
    EmailTokenRepository,  # #email-password|magic-link
    OAuthRepository,  # #google
    SessionRepository,
    RoleRepository,
    RateLimitRepository,
    Protocol,
):
    """Everything one database adapter provides."""

    def init(self) -> None:
        """Creates tables or indexes. Safe to run on every start."""
