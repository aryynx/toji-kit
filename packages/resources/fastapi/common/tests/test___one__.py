"""The __many__ routes with an in-memory store: who may see and change what."""

import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.middleware.errors import add_error_handlers
from app.repositories.types import User
from app.routes.__one___routes import __one___routes
from app.services.session_service import start_session

SAMPLE = {
    @each "__field__": __pySample__,
}


class Sessions:
    def __init__(self):
        self.tokens: dict[str, str] = {}

    def create_session(self, token_hash, user_id, expires_at):
        self.tokens[token_hash] = user_id

    def find_session_user(self, token_hash):
        user_id = self.tokens.get(token_hash)
        return User(user_id, f"{user_id}@example.test", True) if user_id else None


class Store:
    def __init__(self):
        self.rows: dict[str, tuple[str, dict]] = {}

    def list(self, user_id, limit, after, filters):
        own = [item for owner, item in reversed(self.rows.values()) if owner == user_id]
        matching = [item for item in own if all(item.get(key) == value for key, value in filters.items())]
        start = next((i + 1 for i, item in enumerate(matching) if item["id"] == after), 0)
        return matching[start : start + limit + 1]

    def find(self, user_id, item_id):
        owner, item = self.rows.get(item_id, (None, None))
        return item if owner == user_id else None

    def create(self, user_id, values):
        item = {"id": str(uuid.uuid4()), **values}
        self.rows[item["id"]] = (user_id, item)
        return item

    def update(self, user_id, item_id, changes):
        item = self.find(user_id, item_id)
        if item is not None:
            item.update(changes)
        return item

    def remove(self, user_id, item_id):
        return self.find(user_id, item_id) is not None and self.rows.pop(item_id) is not None


@pytest.fixture
def sessions():
    return Sessions()


@pytest.fixture
def api(sessions):
    app = FastAPI()
    add_error_handlers(app)
    app.include_router(__one___routes(sessions, Store()), prefix="/__many__")
    return TestClient(app)


def log_in(api, sessions, user_id):
    api.cookies.clear()
    api.cookies.set("session", start_session(sessions, user_id))


def test_nobody_gets_in_without_logging_in(api):
    assert api.get("/__many__").status_code == 401
    assert api.post("/__many__", json=SAMPLE).status_code == 401


def test_a_user_creates_reads_changes_and_deletes(api, sessions):
    log_in(api, sessions, "ann")
    made = api.post("/__many__", json=SAMPLE)
    assert made.status_code == 201
    path = f"/__many__/{made.json()['__one__']['id']}"
    assert api.get(path).status_code == 200
    assert api.patch(path, json=SAMPLE).status_code == 200
    assert api.delete(path).status_code == 204
    assert api.get(path).status_code == 404


def test_another_user_cannot_see_change_or_delete_it(api, sessions):
    log_in(api, sessions, "ann")
    path = f"/__many__/{api.post('/__many__', json=SAMPLE).json()['__one__']['id']}"
    log_in(api, sessions, "bob")
    assert api.get(path).status_code == 404
    assert api.patch(path, json=SAMPLE).status_code == 404
    assert api.delete(path).status_code == 404
    assert api.get("/__many__").json() == {"__many__": [], "next": None}


def test_lists_come_a_page_at_a_time(api, sessions):
    log_in(api, sessions, "cat")
    for _ in range(3):
        api.post("/__many__", json=SAMPLE)
    first = api.get("/__many__?limit=2").json()
    assert len(first["__many__"]) == 2
    second = api.get(f"/__many__?limit=2&after={first['next']}").json()
    assert len(second["__many__"]) == 1 and second["next"] is None
    for query in ["?limit=0", "?limit=101", "?after=x", "?user_id=ann"]:
        assert api.get(f"/__many__{query}").status_code == 400, query


def test_wrong_or_extra_fields_are_refused(api, sessions):
    log_in(api, sessions, "ann")
    assert api.post("/__many__", json={}).status_code == 400
    assert api.post("/__many__", json={**SAMPLE, "user_id": "bob"}).status_code == 400
    assert api.post("/__many__", json={**SAMPLE, "id": str(uuid.uuid4())}).status_code == 400
    assert api.get("/__many__/not-an-id").status_code == 404
    @choice assert api.post("/__many__", json={**SAMPLE, "__field__": "no such choice"}).status_code == 400
