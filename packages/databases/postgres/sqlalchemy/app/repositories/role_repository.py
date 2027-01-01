import uuid

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from app.models import admins


class PostgresRoleRepository:
    """Needs an engine, set up by PostgresRepository."""

    def is_admin(self, user_id: str) -> bool:
        statement = select(admins.c.user_id).where(admins.c.user_id == uuid.UUID(user_id))
        with self.engine.connect() as connection:
            return connection.execute(statement).first() is not None

    def grant_admin(self, user_id: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(insert(admins).values(user_id=uuid.UUID(user_id)).on_conflict_do_nothing())

    def revoke_admin(self, user_id: str) -> None:
        with self.engine.begin() as connection:
            connection.execute(delete(admins).where(admins.c.user_id == uuid.UUID(user_id)))
