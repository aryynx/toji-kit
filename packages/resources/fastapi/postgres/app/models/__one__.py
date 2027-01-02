import uuid

from sqlalchemy import Boolean, Column, DateTime, Double, ForeignKey, Table, Text, UniqueConstraint, Uuid, func

from app.models.base import metadata

__many__ = Table(
    "__many__", metadata,
    Column("id", Uuid, primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()),
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    @each Column("__field__", __column__, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    # Lets other records link to these only when they have the same owner.
    UniqueConstraint("id", "user_id", name="__many___owner"),
)
