from sqlalchemy import Column, DateTime, ForeignKey, Table, Uuid, func

from app.models.base import metadata

admins = Table(
    "admins", metadata,
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("granted_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
