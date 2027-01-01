import uuid

from sqlalchemy import Column, DateTime, Table, Text, Uuid, func

from app.models.base import metadata

users = Table(
    "users", metadata,
    Column("id", Uuid, primary_key=True, default=uuid.uuid4),
    Column("email", Text, nullable=False, unique=True),
    Column("password_hash", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
