"""Puts the repositories together behind one connection."""

from sqlalchemy import create_engine, delete, func, text
from sqlalchemy.engine import make_url

from app.models import metadata, rate_limits
from app.repositories.email_token_repository import PostgresEmailTokenRepository  # #email-password|magic-link
from app.repositories.oauth_repository import PostgresOAuthRepository  # #google
from app.repositories.password_repository import PostgresPasswordRepository  # #email-password
from app.repositories.rate_limit_repository import PostgresRateLimitRepository
from app.repositories.role_repository import PostgresRoleRepository
from app.repositories.session_repository import PostgresSessionRepository
from app.repositories.user_repository import PostgresUserRepository


class PostgresRepository(
    PostgresUserRepository,
    PostgresPasswordRepository,  # #email-password
    PostgresEmailTokenRepository,  # #email-password|magic-link
    PostgresOAuthRepository,  # #google
    PostgresRoleRepository,
    PostgresSessionRepository,
    PostgresRateLimitRepository,
):
    def __init__(self, url: str):
        # Accepts the usual postgres:// and postgresql:// forms, as Neon gives them.
        self.engine = create_engine(make_url(url).set(drivername="postgresql+psycopg"), pool_pre_ping=True)

    def init(self) -> None:
        with self.engine.begin() as connection:
            # The lock stops two copies of the app creating the same tables at once.
            connection.execute(text("SELECT pg_advisory_xact_lock(727274)"))
            metadata.create_all(connection)
            connection.execute(delete(rate_limits).where(rate_limits.c.reset_at < func.now()))


def create_repository(url: str) -> PostgresRepository:
    return PostgresRepository(url)
