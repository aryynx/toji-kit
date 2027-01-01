# #file google
"""Talks to Google with the OpenID Connect code flow and PKCE. No extra packages needed."""

import base64
import hashlib
import json
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urlencode
from urllib.request import urlopen

AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"


def _post_form(url: str, fields: dict[str, str]) -> dict:
    with urlopen(url, data=urlencode(fields).encode(), timeout=10) as response:
        return json.load(response)


@dataclass(frozen=True)
class GoogleConfig:
    client_id: str
    client_secret: str
    redirect_uri: str
    # Replaced in tests, so they never call Google.
    send: Callable[[str, dict[str, str]], dict] = _post_form


@dataclass(frozen=True)
class GoogleIdentity:
    subject: str
    email: str


@dataclass(frozen=True)
class Attempt:
    """Kept in a short-lived HttpOnly cookie between leaving for Google and coming back."""

    state: str
    nonce: str
    verifier: str


def new_attempt() -> Attempt:
    return Attempt(secrets.token_urlsafe(32), secrets.token_urlsafe(32), secrets.token_urlsafe(32))


def _base64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def authorization_url(config: GoogleConfig, attempt: Attempt) -> str:
    query = {
        "client_id": config.client_id,
        "redirect_uri": config.redirect_uri,
        "response_type": "code",
        "scope": "openid email",
        "state": attempt.state,
        "nonce": attempt.nonce,
        "code_challenge": _base64url(hashlib.sha256(attempt.verifier.encode()).digest()),
        "code_challenge_method": "S256",
    }
    return f"{AUTHORIZE}?{urlencode(query)}"


def exchange_code(config: GoogleConfig, code: str, attempt: Attempt) -> GoogleIdentity:
    answer = config.send(TOKEN, {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": config.client_id,
        "client_secret": config.client_secret,
        "redirect_uri": config.redirect_uri,
        "code_verifier": attempt.verifier,
    })
    # The token came straight from Google over TLS, which OpenID Connect accepts in place of
    # checking its signature. Never use this function on a token that a browser sent.
    payload = answer["id_token"].split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    valid = (
        claims.get("iss") in ("https://accounts.google.com", "accounts.google.com")
        and claims.get("aud") == config.client_id
        and claims.get("exp", 0) > time.time()
        and claims.get("nonce") == attempt.nonce
        and claims.get("email_verified") is True
        and isinstance(claims.get("sub"), str)
        and isinstance(claims.get("email"), str)
    )
    if not valid:
        raise ValueError("Google's answer was not meant for this sign-in.")
    return GoogleIdentity(claims["sub"], claims["email"].lower())
