# #file google
"""Decides which account a Google identity belongs to."""

from typing import Protocol

from app.repositories.types import OAuthRepository, User, UserRepository
from app.services.google_provider import GoogleIdentity
from app.services.proven_email import account_for


class OAuthUserStore(OAuthRepository, UserRepository, Protocol):
    """What Google sign-in needs from a database. It knows nothing about passwords."""


def sign_in_with_google(store: OAuthUserStore, identity: GoogleIdentity) -> User:
    known = store.find_user_by_oauth("google", identity.subject)
    if known:
        return known

    # Google has checked this email, so the account with it belongs to this person.
    user = account_for(store, identity.email)
    store.link_oauth("google", identity.subject, user.id)
    return user
