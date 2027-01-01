# #file google
import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import oauth_accounts, users
from app.repositories.types import User


class PostgresOAuthRepository:
    """Needs an engine, set up by PostgresRepository."""

    def find_user_by_oauth(self, provider: str, subject: str) -> User | None:
        statement = (
            select(users.c.id, users.c.email, users.c.email_verified)
            .join(oauth_accounts, oauth_accounts.c.user_id == users.c.id)
            .where(oauth_accounts.c.provider == provider, oauth_accounts.c.subject == subject)
        )
        with self.engine.connect() as connection:
            row = connection.execute(statement).first()
        return User(str(row.id), row.email, row.email_verified) if row else None

    def link_oauth(self, provider: str, subject: str, user_id: str) -> None:
        statement = postgres_insert(oauth_accounts).values(
            provider=provider, subject=subject, user_id=uuid.UUID(user_id)
        )
        with self.engine.begin() as connection:
            connection.execute(statement.on_conflict_do_nothing())
