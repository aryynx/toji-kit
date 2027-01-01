import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import users
from app.repositories.types import User


class PostgresUserRepository:
    """Needs an engine, set up by PostgresRepository."""

    def find_user_by_email(self, email: str) -> User | None:
        with self.engine.connect() as connection:
            row = connection.execute(select(users.c.id, users.c.email).where(users.c.email == email)).first()
        return User(str(row.id), row.email) if row else None

    def create_user(self, email: str) -> User | None:
        statement = (
            postgres_insert(users)
            .values(id=uuid.uuid4(), email=email)
            .on_conflict_do_nothing(index_elements=["email"])
            .returning(users.c.id)
        )
        with self.engine.begin() as connection:
            user_id = connection.execute(statement).scalar_one_or_none()
        return User(str(user_id), email) if user_id else None
