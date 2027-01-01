import hashlib
import secrets


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    # Only hashes are stored, so a leaked database holds no usable sessions or reset links.
    return hashlib.sha256(token.encode()).hexdigest()
