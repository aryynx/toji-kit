"""Import every model here, so its table gets created."""

from app.models.admin import admins
from app.models.base import metadata
from app.models.email_token import email_tokens  # #email-password|magic-link
from app.models.oauth_account import oauth_accounts  # #google
from app.models.password import password_credentials  # #email-password
from app.models.rate_limit import rate_limits
from app.models.session import sessions
from app.models.user import users

__all__ = [
    "admins",
    "email_tokens",  # #email-password|magic-link
    "metadata",
    "oauth_accounts",  # #google
    "password_credentials",  # #email-password
    "rate_limits",
    "sessions",
    "users",
]
