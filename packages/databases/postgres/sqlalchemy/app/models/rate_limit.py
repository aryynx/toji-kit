from sqlalchemy import Column, DateTime, Integer, Table, Text

from app.models.base import metadata

rate_limits = Table(
    "rate_limits", metadata,
    Column("key", Text, primary_key=True),
    Column("count", Integer, nullable=False),
    Column("reset_at", DateTime(timezone=True), nullable=False),
)
