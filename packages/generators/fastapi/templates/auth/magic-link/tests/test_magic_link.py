# #file magic-link
"""Runs the real app with an in-memory database and mailbox, so nothing else is needed."""

import re
import time
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories.types import User
from app.services.container import Services


class MemoryRepository:
    def is_admin(self, user_id):
        return False

    def __init__(self):
        self.users: list[User] = []
        self.sessions: dict[str, str] = {}
        self.tokens: dict[str, tuple[str, str]] = {}
        self.counts: dict[str, int] = {}
        self.mail: list[str] = []

    def send(self, to, subject, text):
        self.mail.append(text)

    def create_user(self, email):
        if self.find_user_by_email(email):
            return None
        self.users.append(User(str(len(self.users) + 1), email, False))
        return self.users[-1]

    def find_user_by_email(self, email):
        return next((user for user in self.users if user.email == email), None)

    def claim_account(self, user_id):
        if next(user for user in self.users if user.id == user_id).verified:
            return
        self.sessions = {token: owner for token, owner in self.sessions.items() if owner != user_id}
        self.users = [User(u.id, u.email, True) if u.id == user_id else u for u in self.users]

    def create_email_token(self, token_hash, subject, purpose, expires_at):
        self.tokens[token_hash] = (subject, purpose)

    def take_email_token(self, token_hash, purpose):
        found = self.tokens.get(token_hash)
        if not found or found[1] != purpose:
            return None
        del self.tokens[token_hash]
        return found[0]

    def create_session(self, token_hash, user_id, expires_at):
        self.sessions[token_hash] = user_id

    def find_session_user(self, token_hash):
        return next((user for user in self.users if user.id == self.sessions.get(token_hash)), None)

    def delete_session(self, token_hash):
        self.sessions.pop(token_hash, None)

    def hit(self, key, window_seconds):
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key], datetime.now(UTC) + timedelta(seconds=window_seconds)


def setup():
    repo = MemoryRepository()
    api = TestClient(create_app(repo, Services(mailer=repo)), headers={"x-csrf-protection": "1"})
    return repo, api


def link_for(repo, api, email):
    sent = len(repo.mail)
    assert api.post("/auth/magic-link", json={"email": email}).status_code == 200
    for _ in range(100):
        if len(repo.mail) > sent:
            return re.search(r"magic-link\?token=([\w-]+)", repo.mail[-1]).group(1)
        time.sleep(0.02)
    raise AssertionError("No email arrived.")


def test_the_link_logs_you_in_once_and_makes_the_account_only_then():
    repo, api = setup()
    token = link_for(repo, api, "New@Example.test")
    assert repo.users == []
    assert api.post("/auth/magic-link/verify", json={"token": token}).status_code == 200
    assert api.get("/auth/me").json()["user"] == {"id": "1", "email": "new@example.test", "verified": True, "role": "user"}
    assert api.post("/auth/magic-link/verify", json={"token": token}).status_code == 400


def test_removes_the_logins_of_whoever_signed_up_first_with_your_email():
    repo, api = setup()
    planted = repo.create_user("owner@example.test")
    repo.create_session("attackers-session", planted.id, None)
    token = link_for(repo, api, "owner@example.test")
    assert api.post("/auth/magic-link/verify", json={"token": token}).status_code == 200
    assert "attackers-session" not in repo.sessions


def test_refuses_a_made_up_link_and_limits_how_many_can_be_asked_for():
    _, api = setup()
    assert api.post("/auth/magic-link/verify", json={"token": "x" * 43}).status_code == 400
    statuses = [api.post("/auth/magic-link", json={"email": "a@example.test"}).status_code for _ in range(4)]
    assert statuses == [200, 200, 200, 429]
