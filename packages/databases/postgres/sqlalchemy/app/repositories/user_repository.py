import uuid

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import users
from app.models import sessions  # #google|magic-link
from app.models import email_tokens, password_credentials  # #email-password
from app.repositories.types import User


class PostgresUserRepository:
    """Needs an engine, set up by PostgresRepository."""

    def find_user_by_email(self, email: str) -> User | None:
        statement = select(users.c.id, users.c.email, users.c.email_verified).where(users.c.email == email)
        with self.engine.connect() as connection:
            row = connection.execute(statement).first()
        return User(str(row.id), row.email, row.email_verified) if row else None

    def create_user(self, email: str) -> User | None:
        statement = (
            postgres_insert(users)
            .values(id=uuid.uuid4(), email=email)
            .on_conflict_do_nothing(index_elements=["email"])
            .returning(users.c.id)
        )
        with self.engine.begin() as connection:
            user_id = connection.execute(statement).scalar_one_or_none()
        return User(str(user_id), email, False) if user_id else None

    # #if email-password
    def mark_email_verified(self, user_id: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(update(users).where(users.c.id == uuid.UUID(user_id)).values(email_verified=True))
    # #endif

    # #if google|magic-link
    def claim_account(self, user_id: str) -> None:
        owner = uuid.UUID(user_id)
        claim = (
            update(users)
            .where(users.c.id == owner, users.c.email_verified.is_(False))
            .values(email_verified=True)
            .returning(users.c.id)
        )
        # One transaction. A verified account is left alone.
        with self.engine.begin() as connection:
            if connection.execute(claim).scalar_one_or_none() is None:
                return
            connection.execute(delete(password_credentials).where(password_credentials.c.user_id == owner))  # #email-password
            connection.execute(delete(email_tokens).where(email_tokens.c.subject == user_id))  # #email-password
            connection.execute(delete(sessions).where(sessions.c.user_id == owner))
    # #endif
