"""Puts the repositories together behind one connection."""

from pymongo import MongoClient

from app.models.rate_limit import index_rate_limits
from app.models.reset_token import index_reset_tokens  # #email-password
from app.models.session import index_sessions
from app.models.user import index_users
from app.repositories.oauth_repository import MongoOAuthRepository  # #google
from app.repositories.password_repository import MongoPasswordRepository  # #email-password
from app.repositories.rate_limit_repository import MongoRateLimitRepository
from app.repositories.reset_token_repository import MongoResetTokenRepository  # #email-password
from app.repositories.session_repository import MongoSessionRepository
from app.repositories.user_repository import MongoUserRepository


class MongoRepository(
    MongoUserRepository,
    MongoPasswordRepository,  # #email-password
    MongoResetTokenRepository,  # #email-password
    MongoOAuthRepository,  # #google
    MongoSessionRepository,
    MongoRateLimitRepository,
):
    def __init__(self, url: str):
        client = MongoClient(url, serverSelectionTimeoutMS=5000, tz_aware=True)
        database = client.get_default_database("app")
        self.users = database.users
        self.sessions = database.sessions
        self.resets = database.resetTokens  # #email-password
        self.passwords = database.passwordCredentials  # #email-password
        self.oauth_accounts = database.oauthAccounts  # #google
        self.limits = database.rateLimits

    def init(self) -> None:
        index_users(self.users)
        index_sessions(self.sessions)
        index_reset_tokens(self.resets)  # #email-password
        index_rate_limits(self.limits)


def create_repository(url: str) -> MongoRepository:
    return MongoRepository(url)
