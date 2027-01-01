# #file email-password
from sqlalchemy import Column, ForeignKey, Table, Text, Uuid

from app.models.base import metadata

password_credentials = Table(
    "password_credentials", metadata,
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("password_hash", Text, nullable=False),
)
