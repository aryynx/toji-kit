"""Your rules about __many__ go here."""

import uuid

from starlette.exceptions import HTTPException


def _missing() -> HTTPException:
    # Someone else's __one__ looks the same as one that does not exist.
    return HTTPException(404, "Not found.")


def _known(item_id: str) -> str:
    try:
        return str(uuid.UUID(item_id))
    except ValueError:
        raise _missing() from None


def list___many__(store, user_id: str) -> list[dict]:
    return store.list(user_id)


def create___one__(store, user_id: str, values: dict) -> dict:
    return store.create(user_id, values)


def get___one__(store, user_id: str, item_id: str) -> dict:
    found = store.find(user_id, _known(item_id))
    if found is None:
        raise _missing()
    return found


def change___one__(store, user_id: str, item_id: str, changes: dict) -> dict:
    changed = store.update(user_id, _known(item_id), changes)
    if changed is None:
        raise _missing()
    return changed


def delete___one__(store, user_id: str, item_id: str) -> None:
    if not store.remove(user_id, _known(item_id)):
        raise _missing()
