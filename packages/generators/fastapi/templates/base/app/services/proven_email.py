# #file google|magic-link
from app.repositories.types import User, UserRepository


def account_for(store: UserRepository, email: str) -> User:
    """The account for someone who has just proved this email is theirs, made now if there is none."""
    user = store.find_user_by_email(email) or store.create_user(email) or store.find_user_by_email(email)
    if user is None:
        raise RuntimeError("Could not create the account.")
    store.claim_account(user.id)
    return User(user.id, user.email, True)
