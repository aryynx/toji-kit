from datetime import UTC, datetime, timedelta

from app.repositories.types import SessionRepository, User
from app.utils.tokens import hash_token, new_token

LIFETIME = timedelta(days=7)


def start_session(sessions: SessionRepository, user_id: str) -> str:
    token = new_token()
    sessions.create_session(hash_token(token), user_id, datetime.now(UTC) + LIFETIME)
    return token


def session_user(sessions: SessionRepository, token: str) -> User | None:
    return sessions.find_session_user(hash_token(token))


def end_session(sessions: SessionRepository, token: str) -> None:
    sessions.delete_session(hash_token(token))
