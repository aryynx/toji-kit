"""Which records point at which, so links stay owned and are emptied when their target is deleted."""

from starlette.exceptions import HTTPException

from app.repositories.database import database

_links: dict[str, list[tuple[str, str]]] = {}


def link(target: str, collection: str, field: str) -> None:
    _links.setdefault(target, []).append((collection, field))


def owned(target: str, user_id: str, item_id: str | None) -> None:
    """Refuses a link to a record that is missing or that belongs to someone else."""
    if item_id and database()[target].find_one({"_id": item_id, "userId": user_id}, {"_id": 1}) is None:
        raise HTTPException(400, "A linked record was not found.")


def unlink(target: str, user_id: str, item_id: str) -> None:
    """One update for each kind of record that links here, however many records there are."""
    for collection, field in _links.get(target, []):
        database()[collection].update_many({"userId": user_id, field: item_id}, {"$set": {field: None}})
