import uuid

from sqlalchemy import (
    Boolean,
@if choice
    CheckConstraint,
@end
    Column,
    DateTime,
    Double,
    ForeignKey,
@if ref
    ForeignKeyConstraint,
@end
    Index,
    Table,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)

@target import app.models.__targetOne__  # noqa: F401  (a table this one links to)
from app.models.base import metadata

__many__ = Table(
    "__many__", metadata,
    Column("id", Uuid, primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()),
    Column("user_id", Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    @each Column("__field__", __column__, nullable=__nullable__),
    @choice CheckConstraint("__pycheck__", name="__many_____field___choices"),
    # The database refuses a link to another user's record.
    @ref ForeignKeyConstraint(["__field__", "user_id"], ["__target__.id", "__target__.user_id"], ondelete="SET NULL (__field__)"),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    UniqueConstraint("id", "user_id", name="__many___owner"),
)
Index("__many___newest", __many__.c.user_id, __many__.c.created_at.desc(), __many__.c.id.desc())
@filter Index("__many___by___field__", __many__.c.user_id, __many__.c.__field__, __many__.c.created_at.desc(), __many__.c.id.desc())
