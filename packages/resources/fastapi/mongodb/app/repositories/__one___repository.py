import uuid
from datetime import UTC, datetime
from functools import cache

from pymongo import ReturnDocument

from app.repositories.database import database

FIELDS = (
    @each "__field__",
)


def _item(doc: dict) -> dict:
    return {"id": doc["_id"], **{name: doc[name] for name in FIELDS}}


@cache
def _collection():
    collection = database()["__many__"]
    collection.create_index([("userId", 1), ("createdAt", -1)])
    return collection


class __One__Repository:
    """Every method takes the owner, so one user can never reach another's __many__."""

    def list(self, user_id: str) -> list[dict]:
        found = _collection().find({"userId": user_id}).sort("createdAt", -1).limit(100)
        return [_item(doc) for doc in found]

    def find(self, user_id: str, item_id: str) -> dict | None:
        doc = _collection().find_one({"_id": item_id, "userId": user_id})
        return _item(doc) if doc else None

    def create(self, user_id: str, values: dict) -> dict:
        doc = {**values, "_id": str(uuid.uuid4()), "userId": user_id, "createdAt": datetime.now(UTC)}
        _collection().insert_one(doc)
        return _item(doc)

    def update(self, user_id: str, item_id: str, changes: dict) -> dict | None:
        doc = _collection().find_one_and_update(
            {"_id": item_id, "userId": user_id}, {"$set": changes}, return_document=ReturnDocument.AFTER
        )
        return _item(doc) if doc else None

    def remove(self, user_id: str, item_id: str) -> bool:
        return _collection().delete_one({"_id": item_id, "userId": user_id}).deleted_count > 0
