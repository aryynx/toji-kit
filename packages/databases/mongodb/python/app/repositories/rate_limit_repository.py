from datetime import UTC, datetime, timedelta

from pymongo import ReturnDocument


class MongoRateLimitRepository:
    """Needs the collections, set up by MongoRepository."""

    def hit(self, key: str, window_seconds: int) -> tuple[int, datetime]:
        now = datetime.now(UTC)
        still_open = {"$gt": ["$resetAt", now]}
        entry = self.limits.find_one_and_update(
            {"_id": key},
            [{"$set": {
                "count": {"$cond": [still_open, {"$add": ["$count", 1]}, 1]},
                "resetAt": {"$cond": [still_open, "$resetAt", now + timedelta(seconds=window_seconds)]},
            }}],
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return entry["count"], entry["resetAt"]
