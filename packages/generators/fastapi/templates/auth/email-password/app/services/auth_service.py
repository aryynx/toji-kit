from starlette.exceptions import HTTPException

from app.repositories.types import User, UserRepository
from app.utils.passwords import hash_password, verify_password

# Verified when the email is unknown, so both failures take the same time.
DECOY = hash_password("no-such-account")


def register(users: UserRepository, email: str, password: str) -> User:
    user = users.create_user(email, hash_password(password))
    if user is None:
        raise HTTPException(409, "That email is already registered.")
    return user


def authenticate(users: UserRepository, email: str, password: str) -> User:
    found = users.find_user_by_email(email)
    matches = verify_password(password, found.password_hash if found else DECOY)
    if found is None or not matches:
        raise HTTPException(401, "Wrong email or password.")
    return User(found.id, found.email)
