# #file email-password
"""Runs the real app with an in-memory repository, so no database is needed."""

import re
import time
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.repositories.types import StoredUser, User
from app.services.container import Services
from app.services.google_provider import GoogleConfig  # #google
from app.main import create_app


class MemoryRepository:
    def is_admin(self, user_id):
        return False

    def __init__(self):
        self.users: dict[str, StoredUser] = {}
        self.sessions: dict[str, str] = {}
        self.tokens: dict[str, tuple[str, str]] = {}
        self.counts: dict[str, int] = {}
        self.mail: list[str] = []

    def send(self, to, subject, text):
        self.mail.append(text)

    def delete_user_sessions(self, user_id):
        self.sessions = {token: owner for token, owner in self.sessions.items() if owner != user_id}

    def set_password(self, user_id, password_hash):
        for email, user in self.users.items():
            if user.id == user_id:
                self.users[email] = StoredUser(user.id, email, user.verified, password_hash)

    def mark_email_verified(self, user_id):
        for email, user in self.users.items():
            if user.id == user_id:
                self.users[email] = StoredUser(user.id, email, True, user.password_hash)

    def create_email_token(self, token_hash, subject, purpose, expires_at):
        self.tokens[token_hash] = (subject, purpose)

    def take_email_token(self, token_hash, purpose):
        found = self.tokens.get(token_hash)
        if not found or found[1] != purpose:
            return None
        del self.tokens[token_hash]
        return found[0]

    def hit(self, key, window_seconds):
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key], datetime.now(UTC) + timedelta(seconds=window_seconds)

    def init(self):
        pass

    def create_user(self, email):
        return self.create_user_with_password(email, "")

    def create_user_with_password(self, email, password_hash):
        if email in self.users:
            return None
        self.users[email] = StoredUser(str(len(self.users) + 1), email, False, password_hash)
        return User(self.users[email].id, email, False)

    def find_user_by_email(self, email):
        return self.users.get(email)

    def find_credentials(self, email):
        return self.users.get(email)

    def create_session(self, token_hash, user_id, expires_at):
        self.sessions[token_hash] = user_id

    def find_session_user(self, token_hash):
        user_id = self.sessions.get(token_hash)
        return next((User(u.id, u.email, u.verified) for u in self.users.values() if u.id == user_id), None)

    def delete_session(self, token_hash):
        self.sessions.pop(token_hash, None)


CSRF = {"x-csrf-protection": "1"}
ACCOUNT = {"email": "someone@example.test", "password": "correct-horse"}


def client(repo=None):
    repo = repo or MemoryRepository()
    app = create_app(
        repo,
        Services(mailer=repo),
        google=GoogleConfig("id", "secret", "http://app.test/auth/google/callback"),  # #google
    )
    return TestClient(app, headers=CSRF)


def test_sign_up_log_in_read_and_log_out():
    api = client()
    assert api.post("/auth/register", json=ACCOUNT).status_code == 201
    assert api.post("/auth/register", json=ACCOUNT).status_code == 409

    login = api.post("/auth/login", json=ACCOUNT)
    assert login.status_code == 200
    cookie = login.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie

    assert api.get("/auth/me").status_code == 200
    assert api.post("/auth/logout").status_code == 204
    assert api.get("/auth/me").status_code == 401


def test_refuses_bad_input_missing_csrf_header_and_guessing():
    api = client()
    assert api.post("/auth/register", json={"email": "a@b.co", "password": "short"}).status_code == 400
    assert api.post("/auth/register", json={**ACCOUNT, "password": "x" * 20_000}).status_code == 413
    assert api.post("/auth/login", json=ACCOUNT, headers={"x-csrf-protection": "0"}).status_code == 403

    guess = {"email": "guess@example.test", "password": "wrong-password"}
    statuses = [api.post("/auth/login", json=guess).status_code for _ in range(6)]
    assert statuses == [401, 401, 401, 401, 401, 429]


def code_from(repo, page, count=1):
    for _ in range(100):
        found = [text for text in repo.mail if f"/{page}?token=" in text]
        if len(found) >= count:
            return re.search(r"token=([\w-]+)", found[-1]).group(1)
        time.sleep(0.02)
    raise AssertionError(f"No {page} email arrived.")


def test_forgotten_password_link_works_once():
    repo = MemoryRepository()
    api = client(repo)
    api.post("/auth/register", json=ACCOUNT)
    assert api.post("/auth/forgot-password", json={"email": ACCOUNT["email"]}).status_code == 200
    reset = {"token": code_from(repo, "reset-password"), "password": "a-new-password"}
    assert api.post("/auth/reset-password", json=reset).status_code == 204
    assert api.post("/auth/reset-password", json=reset).status_code == 400
    assert api.post("/auth/login", json=ACCOUNT).status_code == 401
    assert api.post("/auth/login", json={**ACCOUNT, "password": reset["password"]}).status_code == 200


def test_email_is_verified_only_by_its_owner_logged_in_and_once():
    repo = MemoryRepository()
    api = client(repo)
    api.post("/auth/register", json=ACCOUNT)
    theirs = {"email": "other@example.test", "password": "correct-horse"}
    token = code_from(repo, "verify-email")
    # Signing up logged them in. Without that session the link does nothing.
    assert api.get("/auth/me").json()["user"]["email"] == ACCOUNT["email"]
    api.cookies.clear()
    assert api.post("/auth/verify-email", json={"token": token}).status_code == 401

    api.post("/auth/register", json=theirs)
    other_token = code_from(repo, "verify-email", 2)
    api.post("/auth/login", json=ACCOUNT)
    assert api.get("/auth/me").json()["user"]["verified"] is False
    # Another account's link.
    assert api.post("/auth/verify-email", json={"token": other_token}).status_code == 400

    assert api.post("/auth/send-verification").status_code == 204
    fresh = code_from(repo, "verify-email", 3)
    # A verification code cannot reset a password.
    assert api.post("/auth/reset-password", json={"token": fresh, "password": "another-one"}).status_code == 400
    assert api.post("/auth/verify-email", json={"token": fresh}).status_code == 204
    assert api.post("/auth/verify-email", json={"token": fresh}).status_code == 400
    assert api.get("/auth/me").json()["user"]["verified"] is True
