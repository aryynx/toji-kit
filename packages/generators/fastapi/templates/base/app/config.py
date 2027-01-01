import os
from dataclasses import dataclass

from dotenv import load_dotenv

from app.services.google_provider import GoogleConfig  # #google


@dataclass(frozen=True)
class Env:
    database_url: str
    smtp_url: str  # #email-password|magic-link
    mail_from: str  # #email-password|magic-link
    app_url: str
    host: str
    port: int
    production: bool
    google: GoogleConfig  # #google


def _required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"Missing environment variable {name}. Copy .env.example to .env and set it.")
    return value


def load_env() -> Env:
    load_dotenv()
    port = os.environ.get("PORT", "8000")
    if not port.isdigit() or not 0 < int(port) < 65536:
        raise SystemExit("PORT must be a number from 1 to 65535.")
    return Env(
        database_url=_required("DATABASE_URL"),
        smtp_url=_required("SMTP_URL"),  # #email-password|magic-link
        mail_from=os.environ.get("MAIL_FROM", "no-reply@example.test"),  # #email-password|magic-link
        # #if google
        google=GoogleConfig(
            client_id=_required("GOOGLE_CLIENT_ID"),
            client_secret=_required("GOOGLE_CLIENT_SECRET"),
            # Must match an "Authorized redirect URI" in the Google Cloud console exactly.
            redirect_uri=f"{os.environ.get('PUBLIC_URL', f'http://localhost:{port}')}/auth/google/callback",
        ),
        # #endif
        # Reset links point here. It is never taken from the request, which an attacker controls.
        app_url=os.environ.get("APP_URL", "http://localhost:3000"),
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(port),
        production=os.environ.get("APP_ENV") == "production",
    )
