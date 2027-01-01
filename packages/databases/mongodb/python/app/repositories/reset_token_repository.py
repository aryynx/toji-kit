# #file email-password
from datetime import UTC, datetime

from bson import ObjectId


class MongoResetTokenRepository:
    """Needs the collections, set up by MongoRepository."""

    def create_reset_token(self, token_hash: str, user_id: str, expires_at: datetime) -> None:
        self.resets.insert_one({"_id": token_hash, "userId": ObjectId(user_id), "expiresAt": expires_at})

    def take_reset_token(self, token_hash: str) -> str | None:
        found = self.resets.find_one_and_delete({"_id": token_hash, "expiresAt": {"$gt": datetime.now(UTC)}})
        return str(found["userId"]) if found else None
