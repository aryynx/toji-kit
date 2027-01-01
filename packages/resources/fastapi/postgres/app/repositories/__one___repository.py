import uuid

from sqlalchemy import delete, insert, select, update

from app.models.__one__ import __many__
from app.repositories.database import engine

FIELDS = (
    @each "__field__",
)


def _item(row) -> dict:
    return {"id": str(row.id), **{name: row._mapping[name] for name in FIELDS}}


def _own(user_id: str, item_id: str):
    return (__many__.c.id == uuid.UUID(item_id)) & (__many__.c.user_id == uuid.UUID(user_id))


class __One__Repository:
    """Every method takes the owner, so one user can never reach another's __many__."""

    def list(self, user_id: str) -> list[dict]:
        query = select(__many__).where(__many__.c.user_id == uuid.UUID(user_id))
        with engine().connect() as connection:
            rows = connection.execute(query.order_by(__many__.c.created_at.desc()).limit(100))
            return [_item(row) for row in rows]

    def find(self, user_id: str, item_id: str) -> dict | None:
        with engine().connect() as connection:
            row = connection.execute(select(__many__).where(_own(user_id, item_id))).first()
            return _item(row) if row else None

    def create(self, user_id: str, values: dict) -> dict:
        query = insert(__many__).values(**values, user_id=uuid.UUID(user_id)).returning(__many__)
        with engine().begin() as connection:
            return _item(connection.execute(query).first())

    def update(self, user_id: str, item_id: str, changes: dict) -> dict | None:
        query = update(__many__).where(_own(user_id, item_id)).values(**changes).returning(__many__)
        with engine().begin() as connection:
            row = connection.execute(query).first()
            return _item(row) if row else None

    def remove(self, user_id: str, item_id: str) -> bool:
        with engine().begin() as connection:
            return connection.execute(delete(__many__).where(_own(user_id, item_id))).rowcount > 0
