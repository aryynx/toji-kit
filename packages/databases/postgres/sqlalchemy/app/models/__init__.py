"""Import every model here, so its table gets created."""

from app.models.base import metadata
from app.models.rate_limit import rate_limits
from app.models.reset_token import reset_tokens
from app.models.session import sessions
from app.models.user import users

__all__ = ["metadata", "rate_limits", "reset_tokens", "sessions", "users"]
