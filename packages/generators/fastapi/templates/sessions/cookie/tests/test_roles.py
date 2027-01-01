"""Attacks on the admin role, against the real app with an in-memory database."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories.types import User
from app.services.admin_service import make_admin, remove_admin
from app.services.container import Services
from app.services.google_provider import GoogleConfig  # #google
from app.services.session_service import start_session


class MemoryRepository:
    def __init__(self):
        self.users = [
            User("1", "boss@example.test", True),
            User("2", "someone@example.test", True),
            User("3", "unproven@example.test", False),
        ]
        self.admins: set[str] = set()
        self.sessions: dict[str, str] = {}

    def is_admin(self, user_id):
        return user_id in self.admins

    def grant_admin(self, user_id):
        self.admins.add(user_id)

    def revoke_admin(self, user_id):
        self.admins.discard(user_id)

    def find_user_by_email(self, email):
        return next((user for user in self.users if user.email == email), None)

    def create_session(self, token_hash, user_id, expires_at):
        self.sessions[token_hash] = user_id

    def find_session_user(self, token_hash):
        return next((user for user in self.users if user.id == self.sessions.get(token_hash)), None)

    def delete_session(self, token_hash):
        self.sessions.pop(token_hash, None)

    def delete_user_sessions(self, user_id):
        self.sessions = {token: owner for token, owner in self.sessions.items() if owner != user_id}

    def hit(self, key, window_seconds):
        return 1, datetime.now(UTC) + timedelta(seconds=window_seconds)


@pytest.fixture
def repo():
    return MemoryRepository()


@pytest.fixture
def api(repo):
    services = Services(
        mailer=repo,  # #email-password|magic-link
    )
    app = create_app(
        repo,
        services,
        google=GoogleConfig("id", "secret", "http://app.test/auth/google/callback"),  # #google
    )
    return TestClient(app, headers={"x-csrf-protection": "1"}, follow_redirects=False)


def log_in(repo, user_id):
    return {"cookie": f"session={start_session(repo, user_id)}"}


def test_only_a_logged_in_admin_gets_in(repo, api):
    assert api.get("/admin/check").status_code == 401
    assert api.get("/admin/check", headers=log_in(repo, "2")).status_code == 403


def test_claiming_to_be_an_admin_changes_nothing(repo, api):
    mine = log_in(repo, "2")["cookie"]
    claims = {"cookie": f"{mine}; role=admin; isAdmin=true", "x-role": "admin", "authorization": "Bearer admin"}
    assert api.get("/admin/check?role=admin", headers=claims).status_code == 403
    assert api.get("/admin/check", headers={"cookie": "session=admin"}).status_code == 401
    assert api.get("/admin/check", headers={"cookie": "session=" + "a" * 43}).status_code == 401


def test_another_spelling_or_method_does_not_slip_past(repo, api):
    mine = log_in(repo, "2")
    for path in ["/ADMIN/check", "/admin/CHECK", "/admin/check/", "//admin/check", "/admin/%63heck", "/admin/../admin/check"]:
        assert api.get(path, headers=mine).status_code != 200, path
    for method in ["POST", "PUT", "PATCH", "DELETE"]:
        assert api.request(method, "/admin/check", headers=mine).status_code != 200, method


def test_an_unverified_or_unknown_account_cannot_be_made_admin(repo):
    with pytest.raises(ValueError, match="not verified"):
        make_admin(repo, "unproven@example.test")
    with pytest.raises(ValueError, match="No account"):
        make_admin(repo, "nobody@example.test")
    assert not repo.admins


def test_becoming_admin_ends_old_logins_and_losing_it_works_at_once(repo, api):
    before = log_in(repo, "1")
    make_admin(repo, "Boss@Example.test")
    # A session taken before the promotion is worth nothing now.
    assert api.get("/admin/check", headers=before).status_code == 401
    mine = log_in(repo, "1")
    assert api.get("/admin/check", headers=mine).status_code == 200
    assert api.get("/auth/me", headers=mine).json()["user"]["role"] == "admin"

    remove_admin(repo, "boss@example.test")
    assert api.get("/admin/check", headers=mine).status_code == 403


# #if email-password
def test_signing_up_cannot_ask_for_a_role(repo, api):
    body = {"email": "new@example.test", "password": "correct-horse", "role": "admin"}
    assert api.post("/auth/register", json=body).status_code == 400
    assert not repo.admins
# #endif
