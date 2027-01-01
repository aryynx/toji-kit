# #file email-password
import uuid

from sqlalchemy import insert, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import password_credentials, users
from app.repositories.types import StoredUser, User


class PostgresPasswordRepository:
    """Needs an engine, set up by PostgresRepository."""

    def create_user_with_password(self, email: str, password_hash: str) -> User | None:
        user_id = uuid.uuid4()
        statement = (
            postgres_insert(users)
            .values(id=user_id, email=email)
            .on_conflict_do_nothing(index_elements=["email"])
            .returning(users.c.id)
        )
        # One transaction, so a user is never left without the password they signed up with.
        with self.engine.begin() as connection:
            if connection.execute(statement).scalar_one_or_none() is None:
                return None
            connection.execute(insert(password_credentials).values(user_id=user_id, password_hash=password_hash))
        return User(str(user_id), email, False)

    def find_credentials(self, email: str) -> StoredUser | None:
        statement = (
            select(users.c.id, users.c.email, users.c.email_verified, password_credentials.c.password_hash)
            .join(password_credentials, password_credentials.c.user_id == users.c.id)
            .where(users.c.email == email)
        )
        with self.engine.connect() as connection:
            row = connection.execute(statement).first()
        return StoredUser(str(row.id), row.email, row.email_verified, row.password_hash) if row else None

    def set_password(self, user_id: str, password_hash: str) -> None:
        statement = postgres_insert(password_credentials).values(user_id=uuid.UUID(user_id), password_hash=password_hash)
        statement = statement.on_conflict_do_update(
            index_elements=["user_id"], set_={"password_hash": password_hash}
        )
        with self.engine.begin() as connection:
            connection.execute(statement)
