# #file email-password
from sqlalchemy import Column, DateTime, ForeignKey, Table, Text, Uuid

from app.models.base import metadata

reset_tokens = Table(
    "reset_tokens", metadata,
    Column("token_hash", Text, primary_key=True),
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)
