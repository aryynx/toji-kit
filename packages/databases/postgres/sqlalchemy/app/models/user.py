import uuid

from sqlalchemy import false, func, Boolean, Column, DateTime, Table, Text, Uuid

from app.models.base import metadata

users = Table(
    "users", metadata,
    # The database fills the id too, so other tools can add rows.
    Column("id", Uuid, primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()),
    Column("email", Text, nullable=False, unique=True),
    Column("email_verified", Boolean, nullable=False, server_default=false()),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
