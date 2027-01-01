from datetime import datetime, timedelta

from sqlalchemy import case, func
from sqlalchemy.dialects.postgresql import insert as postgres_insert

from app.models import rate_limits


class PostgresRateLimitRepository:
    """Needs an engine, set up by PostgresRepository."""

    def hit(self, key: str, window_seconds: int) -> tuple[int, datetime]:
        expired = rate_limits.c.reset_at <= func.now()
        statement = postgres_insert(rate_limits).values(
            key=key, count=1, reset_at=func.now() + timedelta(seconds=window_seconds)
        )
        statement = statement.on_conflict_do_update(
            index_elements=["key"],
            set_={
                "count": case((expired, 1), else_=rate_limits.c.count + 1),
                "reset_at": case((expired, statement.excluded.reset_at), else_=rate_limits.c.reset_at),
            },
        ).returning(rate_limits.c.count, rate_limits.c.reset_at)
        with self.engine.begin() as connection:
            row = connection.execute(statement).one()
        return row[0], row[1]
