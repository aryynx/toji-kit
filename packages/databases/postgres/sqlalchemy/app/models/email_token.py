# #file email-password|magic-link
from sqlalchemy import Column, DateTime, Table, Text

from app.models.base import metadata

email_tokens = Table(
    "email_tokens", metadata,
    Column("token_hash", Text, primary_key=True),
    Column("subject", Text, nullable=False),
    Column("purpose", Text, nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)
