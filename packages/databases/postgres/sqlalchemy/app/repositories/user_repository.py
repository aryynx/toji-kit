import uuid

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import users
from app.repositories.types import StoredUser, User


class PostgresUserRepository:
    """Needs an engine, set up by PostgresRepository."""

    def create_user(self, email: str, password_hash: str) -> User | None:
        statement = (
            postgres_insert(users)
            .values(id=uuid.uuid4(), email=email, password_hash=password_hash)
            .on_conflict_do_nothing(index_elements=["email"])
            .returning(users.c.id)
        )
        with self.engine.begin() as connection:
            user_id = connection.execute(statement).scalar_one_or_none()
        return User(str(user_id), email) if user_id else None

    def find_user_by_email(self, email: str) -> StoredUser | None:
        statement = select(users.c.id, users.c.email, users.c.password_hash).where(users.c.email == email)
        with self.engine.connect() as connection:
            row = connection.execute(statement).first()
        return StoredUser(str(row.id), row.email, row.password_hash) if row else None

    def update_password(self, user_id: str, password_hash: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                update(users).where(users.c.id == uuid.UUID(user_id)).values(password_hash=password_hash)
            )
