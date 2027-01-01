# #file google
"""The two steps of signing in with Google."""

import logging
import re
from urllib.parse import urlencode

from fastapi import Request
from fastapi.responses import RedirectResponse

from app.repositories.types import Repository
from app.services.google_provider import Attempt, GoogleConfig, authorization_url, exchange_code, new_attempt
from app.services.google_service import sign_in_with_google
from app.services.session_service import session_user, start_session
from app.utils.cookies import read_session_cookie, set_session_cookie

ATTEMPT = "oauth"
PATH = "/auth/google"


class GoogleController:
    def __init__(self, repo: Repository, config: GoogleConfig, app_url: str, production: bool):
        self.repo = repo
        self.config = config
        self.app_url = app_url
        self.production = production

    def start(self) -> RedirectResponse:
        attempt = new_attempt()
        response = RedirectResponse(authorization_url(self.config, attempt), status_code=302)
        response.set_cookie(
            ATTEMPT, f"{attempt.state}.{attempt.nonce}.{attempt.verifier}", max_age=600, path=PATH,
            httponly=True, samesite="lax", secure=self.production,
        )
        return response

    def _back(self, error: str | None = None) -> RedirectResponse:
        target = self.app_url
        if error:
            target += ("&" if "?" in target else "?") + urlencode({"error": error})
        response = RedirectResponse(target, status_code=302)
        response.delete_cookie(ATTEMPT, path=PATH)
        return response

    def callback(self, request: Request, code: str | None, state: str | None) -> RedirectResponse:
        parts = request.cookies.get(ATTEMPT, "").split(".")
        # The state proves this browser started the attempt, so nobody can log you in as themselves.
        if not code or len(parts) != 3 or not all(re.fullmatch(r"[\w-]+", part) for part in parts) or state != parts[0]:
            return self._back("google_failed")
        try:
            identity = exchange_code(self.config, code, Attempt(*parts))
        except Exception as error:
            logging.error("Google sign-in failed: %s", error)
            return self._back("google_failed")

        token = read_session_cookie(request)
        user = sign_in_with_google(self.repo, identity, session_user(self.repo, token) if token else None)
        if user is None:
            return self._back("login_to_link")
        response = self._back()
        set_session_cookie(response, start_session(self.repo, user.id), self.production)
        return response
