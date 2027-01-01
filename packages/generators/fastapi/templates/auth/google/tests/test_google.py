# #file google
"""Runs the real app with an in-memory database and a pretend Google, so nothing else is needed."""

import base64
import json
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories.types import User
from app.services.container import Services
from app.services.google_provider import GoogleConfig


class MemoryRepository:
    def is_admin(self, user_id):
        return False

    def __init__(self):
        self.users: list[User] = []
        self.links: dict[str, str] = {}
        self.sessions: dict[str, str] = {}
        self.passwords: dict[str, str] = {}

    def _by_id(self, user_id):
        return next((user for user in self.users if user.id == user_id), None)

    def create_user(self, email):
        if self.find_user_by_email(email):
            return None
        self.users.append(User(str(len(self.users) + 1), email, False))
        return self.users[-1]

    def find_user_by_email(self, email):
        return next((user for user in self.users if user.email == email), None)

    def mark_email_verified(self, user_id):
        self.users = [User(u.id, u.email, True) if u.id == user_id else u for u in self.users]

    def claim_account(self, user_id):
        if self._by_id(user_id).verified:
            return
        self.passwords.pop(user_id, None)
        self.sessions = {token: owner for token, owner in self.sessions.items() if owner != user_id}
        self.mark_email_verified(user_id)

    def find_user_by_oauth(self, provider, subject):
        return self._by_id(self.links.get(f"{provider}:{subject}"))

    def link_oauth(self, provider, subject, user_id):
        self.links[f"{provider}:{subject}"] = user_id

    def create_session(self, token_hash, user_id, expires_at):
        self.sessions[token_hash] = user_id

    def find_session_user(self, token_hash):
        return self._by_id(self.sessions.get(token_hash))

    def delete_session(self, token_hash):
        self.sessions.pop(token_hash, None)

    def hit(self, key, window_seconds):
        return 1, datetime.now(UTC) + timedelta(seconds=window_seconds)

    def send(self, to, subject, text):
        pass


def setup():
    repo = MemoryRepository()
    claims: dict = {}

    def pretend_google(_url, _fields):
        payload = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
        return {"id_token": f"h.{payload}.s"}

    app = create_app(
        repo,
        Services(
            mailer=repo,  # #email-password|magic-link
        ),
        app_url="http://app.test/home",
        google=GoogleConfig("client", "secret", "http://app.test/auth/google/callback", pretend_google),
    )
    return repo, claims, TestClient(app, follow_redirects=False)


def sign_in(api, claims, email, subject, **change):
    api.cookies.clear()
    start = api.get("/auth/google")
    assert start.status_code == 302
    sent = parse_qs(urlsplit(start.headers["location"]).query)
    assert sent["code_challenge_method"] == ["S256"]
    claims.clear()
    claims.update(
        iss="https://accounts.google.com", aud="client", exp=time.time() + 60, nonce=sent["nonce"][0],
        email_verified=True, sub=subject, email=email,
    )
    claims.update(change)
    return api.get(f"/auth/google/callback?code=c&state={sent['state'][0]}")


def test_a_new_person_is_signed_in_and_keeps_one_account():
    repo, claims, api = setup()
    back = sign_in(api, claims, "Sam@Example.test", "g-1")
    assert back.headers["location"] == "http://app.test/home"
    assert api.get("/auth/me").json()["user"]["email"] == "sam@example.test"
    sign_in(api, claims, "sam@example.test", "g-1")
    assert len(repo.users) == 1


def test_signing_up_first_with_someones_email_does_not_keep_a_way_in():
    repo, claims, api = setup()
    planted = repo.create_user("owner@example.test")
    repo.passwords[planted.id] = "attackers-password"
    repo.create_session("attackers-session", planted.id, None)

    back = sign_in(api, claims, "owner@example.test", "g-2")
    assert back.headers["location"] == "http://app.test/home"
    assert planted.id not in repo.passwords
    assert "attackers-session" not in repo.sessions
    assert api.get("/auth/me").json()["user"]["verified"] is True


def test_a_verified_account_keeps_its_password_when_google_is_added():
    repo, claims, api = setup()
    known = repo.create_user("known@example.test")
    repo.mark_email_verified(known.id)
    repo.passwords[known.id] = "their-password"
    repo.create_session("their-session", known.id, None)

    sign_in(api, claims, "known@example.test", "g-4")
    assert repo.passwords[known.id] == "their-password"
    assert "their-session" in repo.sessions


def test_refuses_forged_returns_and_answers_for_someone_else():
    repo, claims, api = setup()
    forged = api.get("/auth/google/callback?code=c&state=made-up")
    assert forged.headers["location"] == "http://app.test/home?error=google_failed"
    for wrong in ({"aud": "other"}, {"nonce": "old"}, {"exp": 1}, {"email_verified": False}, {"iss": "evil"}):
        sign_in(api, claims, "eve@example.test", "g-3", **wrong)
        assert api.get("/auth/me").status_code == 401
    assert repo.users == []
