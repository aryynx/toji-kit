# #file google
from sqlalchemy import Column, ForeignKey, Table, Text, Uuid

from app.models.base import metadata

oauth_accounts = Table(
    "oauth_accounts", metadata,
    Column("provider", Text, primary_key=True),
    Column("subject", Text, primary_key=True),
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
)
