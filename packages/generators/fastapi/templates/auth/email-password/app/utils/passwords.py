# #file email-password
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError

# Argon2id with the OWASP minimum: 19 MiB memory, 2 passes, 1 lane.
hasher = PasswordHasher(memory_cost=19_456, time_cost=2, parallelism=1)


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password: str, stored: str) -> bool:
    try:
        return hasher.verify(stored, password)
    except VerificationError:
        return False
