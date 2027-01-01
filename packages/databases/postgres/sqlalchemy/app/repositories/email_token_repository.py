# #file email-password|magic-link
from datetime import datetime

from sqlalchemy import delete, func, insert

from app.models import email_tokens


class PostgresEmailTokenRepository:
    """Needs an engine, set up by PostgresRepository."""

    def create_email_token(self, token_hash: str, subject: str, purpose: str, expires_at: datetime) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                insert(email_tokens).values(
                    token_hash=token_hash, subject=subject, purpose=purpose, expires_at=expires_at
                )
            )

    def take_email_token(self, token_hash: str, purpose: str) -> str | None:
        statement = (
            delete(email_tokens)
            .where(
                email_tokens.c.token_hash == token_hash,
                email_tokens.c.purpose == purpose,
                email_tokens.c.expires_at > func.now(),
            )
            .returning(email_tokens.c.subject)
        )
        with self.engine.begin() as connection:
            return connection.execute(statement).scalar_one_or_none()
