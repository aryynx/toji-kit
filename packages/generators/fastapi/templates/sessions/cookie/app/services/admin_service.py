"""Giving and taking away the admin role. Only the make_admin command calls this: no web route does."""

from typing import Protocol

from app.repositories.types import RoleRepository, SessionRepository, User, UserRepository


class AdminStore(UserRepository, RoleRepository, SessionRepository, Protocol): ...


def _account(repo: UserRepository, email: str) -> User:
    user = repo.find_user_by_email(email.strip().lower())
    if user is None:
        raise ValueError("No account has that email.")
    return user


def make_admin(repo: AdminStore, email: str) -> None:
    user = _account(repo, email)
    # Anyone can sign up with an email that is not theirs. Only its owner can verify it.
    if not user.verified:
        raise ValueError("That account has not verified its email yet.")
    repo.grant_admin(user.id)
    # A login from before (perhaps a stolen one) must not turn into an admin login.
    repo.delete_user_sessions(user.id)


def remove_admin(repo: AdminStore, email: str) -> None:
    repo.revoke_admin(_account(repo, email).id)
