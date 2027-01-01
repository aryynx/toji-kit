# #file google
"""Decides which account a Google identity belongs to."""

from typing import Protocol

from app.repositories.types import OAuthRepository, User, UserRepository
from app.services.google_provider import GoogleIdentity


class OAuthUserStore(OAuthRepository, UserRepository, Protocol):
    """What Google sign-in needs from a database. It knows nothing about passwords."""


def sign_in_with_google(store: OAuthUserStore, identity: GoogleIdentity, logged_in: User | None) -> User | None:
    """Returns None when the person must log in first to link Google to their account."""
    known = store.find_user_by_oauth("google", identity.subject)
    if known:
        return known

    existing = store.find_user_by_email(identity.email)
    # A matching email is not proof of owning the account: someone else may have registered it
    # first. Link only when its owner is already logged in.
    if existing and (logged_in is None or logged_in.id != existing.id):
        return None

    user = existing or store.create_user(identity.email)
    if user is None:
        return None
    store.link_oauth("google", identity.subject, user.id)
    return User(user.id, user.email)
