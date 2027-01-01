import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class Env:
    database_url: str
    smtp_url: str
    mail_from: str
    app_url: str
    host: str
    port: int
    production: bool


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
        smtp_url=_required("SMTP_URL"),
        mail_from=os.environ.get("MAIL_FROM", "no-reply@example.test"),
        # Reset links point here. It is never taken from the request, which an attacker controls.
        app_url=os.environ.get("APP_URL", "http://localhost:3000"),
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(port),
        production=os.environ.get("APP_ENV") == "production",
    )
