"""Puts the repositories together behind one connection."""

from pymongo import MongoClient

from app.models.email_token import index_email_tokens  # #email-password|magic-link
from app.models.rate_limit import index_rate_limits
from app.models.session import index_sessions
from app.models.user import index_users
from app.repositories.email_token_repository import MongoEmailTokenRepository  # #email-password|magic-link
from app.repositories.oauth_repository import MongoOAuthRepository  # #google
from app.repositories.password_repository import MongoPasswordRepository  # #email-password
from app.repositories.rate_limit_repository import MongoRateLimitRepository
from app.repositories.role_repository import MongoRoleRepository
from app.repositories.session_repository import MongoSessionRepository
from app.repositories.user_repository import MongoUserRepository


class MongoRepository(
    MongoUserRepository,
    MongoPasswordRepository,  # #email-password
    MongoEmailTokenRepository,  # #email-password|magic-link
    MongoOAuthRepository,  # #google
    MongoRoleRepository,
    MongoSessionRepository,
    MongoRateLimitRepository,
):
    def __init__(self, url: str):
        client = MongoClient(url, serverSelectionTimeoutMS=5000, tz_aware=True)
        database = client.get_default_database("app")
        self.users = database.users
        self.sessions = database.sessions
        self.admins = database.admins
        self.email_tokens = database.emailTokens  # #email-password|magic-link
        self.passwords = database.passwordCredentials  # #email-password
        self.oauth_accounts = database.oauthAccounts  # #google
        self.limits = database.rateLimits

    def init(self) -> None:
        index_users(self.users)
        index_sessions(self.sessions)
        index_email_tokens(self.email_tokens)  # #email-password|magic-link
        index_rate_limits(self.limits)


def create_repository(url: str) -> MongoRepository:
    return MongoRepository(url)
