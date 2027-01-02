import uuid
from datetime import UTC, datetime
from functools import cache

from pymongo import ReturnDocument

from app.repositories.database import database
@if ref
from app.repositories.links import link, owned, unlink
@end
@if noref
from app.repositories.links import unlink
@end

FIELDS = (
    @each "__field__",
)
@if ref

@ref link("__target__", "__many__", "__field__")
@end


def _item(doc: dict) -> dict:
    return {"id": doc["_id"], **{name: doc[name] for name in FIELDS}}


@cache
def _collection():
    collection = database()["__many__"]
    collection.create_index([("userId", 1), ("createdAt", -1), ("_id", -1)])
    @filter collection.create_index([("userId", 1), ("__field__", 1), ("createdAt", -1), ("_id", -1)])
    return collection


class __One__Repository:
    """Every method takes the owner, so one user can never reach another's __many__."""

    def list(self, user_id: str, limit: int, after: str | None, filters: dict) -> list[dict]:
        query = {**filters, "userId": user_id}
        if after:
            last = _collection().find_one({"_id": after, "userId": user_id}, {"createdAt": 1})
            if last is None:
                return []
            # Starts right after the last item seen, so a late page costs the same as the first.
            seen = last["createdAt"]
            query["$or"] = [{"createdAt": {"$lt": seen}}, {"createdAt": seen, "_id": {"$lt": after}}]
        found = _collection().find(query).sort([("createdAt", -1), ("_id", -1)]).limit(limit + 1)
        return [_item(doc) for doc in found]

    def find(self, user_id: str, item_id: str) -> dict | None:
        doc = _collection().find_one({"_id": item_id, "userId": user_id})
        return _item(doc) if doc else None

    def create(self, user_id: str, values: dict) -> dict:
        @ref owned("__target__", user_id, values.get("__field__"))
        doc = {**values, "_id": str(uuid.uuid4()), "userId": user_id, "createdAt": datetime.now(UTC)}
        _collection().insert_one(doc)
        return _item(doc)

    def update(self, user_id: str, item_id: str, changes: dict) -> dict | None:
        @ref owned("__target__", user_id, changes.get("__field__"))
        doc = _collection().find_one_and_update(
            {"_id": item_id, "userId": user_id}, {"$set": changes}, return_document=ReturnDocument.AFTER
        )
        return _item(doc) if doc else None

    def remove(self, user_id: str, item_id: str) -> bool:
        gone = _collection().delete_one({"_id": item_id, "userId": user_id}).deleted_count > 0
        if gone:
            unlink("__many__", user_id, item_id)
        return gone
