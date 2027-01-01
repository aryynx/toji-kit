# #file email-password
import uuid
from datetime import datetime

from sqlalchemy import delete, func, insert

from app.models import reset_tokens


class PostgresResetTokenRepository:
    """Needs an engine, set up by PostgresRepository."""

    def create_reset_token(self, token_hash: str, user_id: str, expires_at: datetime) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                insert(reset_tokens).values(token_hash=token_hash, user_id=uuid.UUID(user_id), expires_at=expires_at)
            )

    def take_reset_token(self, token_hash: str) -> str | None:
        statement = (
            delete(reset_tokens)
            .where(reset_tokens.c.token_hash == token_hash, reset_tokens.c.expires_at > func.now())
            .returning(reset_tokens.c.user_id)
        )
        with self.engine.begin() as connection:
            user_id = connection.execute(statement).scalar_one_or_none()
        return str(user_id) if user_id else None
