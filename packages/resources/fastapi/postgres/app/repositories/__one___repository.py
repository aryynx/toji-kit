import uuid

from sqlalchemy import delete, insert, select, tuple_, update
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException

from app.models.__one__ import __many__
from app.repositories.database import engine

FIELDS = (
    @each "__field__",
)


def _item(row) -> dict:
    values = {name: row._mapping[name] for name in FIELDS}
    return {"id": str(row.id), **{name: str(v) if isinstance(v, uuid.UUID) else v for name, v in values.items()}}


def _own(user_id: str, item_id: str):
    return (__many__.c.id == uuid.UUID(item_id)) & (__many__.c.user_id == uuid.UUID(user_id))


def _write(query):
    try:
        with engine().begin() as connection:
            row = connection.execute(query).first()
            return _item(row) if row else None
    except IntegrityError as error:
        # A link to a record that is missing, or that belongs to someone else.
        if getattr(error.orig, "sqlstate", None) == "23503":
            raise HTTPException(400, "A linked record was not found.") from None
        raise


class __One__Repository:
    """Every method takes the owner, so one user can never reach another's __many__."""

    def list(self, user_id: str, limit: int, after: str | None, filters: dict) -> list[dict]:
        columns = __many__.c
        query = select(__many__).where(columns.user_id == uuid.UUID(user_id))
        for name, value in filters.items():
            query = query.where(columns[name] == value)
        if after:
            # Starts right after the last item seen, so a late page costs the same as the first.
            seen = select(columns.created_at).where(_own(user_id, after)).scalar_subquery()
            query = query.where(tuple_(columns.created_at, columns.id) < tuple_(seen, uuid.UUID(after)))
        query = query.order_by(columns.created_at.desc(), columns.id.desc()).limit(limit + 1)
        with engine().connect() as connection:
            return [_item(row) for row in connection.execute(query)]

    def find(self, user_id: str, item_id: str) -> dict | None:
        with engine().connect() as connection:
            row = connection.execute(select(__many__).where(_own(user_id, item_id))).first()
            return _item(row) if row else None

    def create(self, user_id: str, values: dict) -> dict:
        query = insert(__many__).values(**values, user_id=uuid.UUID(user_id)).returning(__many__)
        return _write(query)

    def update(self, user_id: str, item_id: str, changes: dict) -> dict | None:
        query = update(__many__).where(_own(user_id, item_id)).values(**changes).returning(__many__)
        return _write(query)

    def remove(self, user_id: str, item_id: str) -> bool:
        with engine().begin() as connection:
            return connection.execute(delete(__many__).where(_own(user_id, item_id))).rowcount > 0
