import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, insert, select

from app.models import sessions, users
from app.repositories.types import User


class PostgresSessionRepository:
    """Needs an engine, set up by PostgresRepository."""

    def create_session(self, token_hash: str, user_id: str, expires_at: datetime) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                insert(sessions).values(token_hash=token_hash, user_id=uuid.UUID(user_id), expires_at=expires_at)
            )

    def find_session_user(self, token_hash: str) -> User | None:
        statement = (
            select(users.c.id, users.c.email, users.c.email_verified)
            .join(sessions, sessions.c.user_id == users.c.id)
            .where(sessions.c.token_hash == token_hash, sessions.c.expires_at > datetime.now(UTC))
        )
        with self.engine.connect() as connection:
            row = connection.execute(statement).first()
        return User(str(row.id), row.email, row.email_verified) if row else None

    def delete_session(self, token_hash: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(delete(sessions).where(sessions.c.token_hash == token_hash))

    def delete_user_sessions(self, user_id: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(delete(sessions).where(sessions.c.user_id == uuid.UUID(user_id)))
