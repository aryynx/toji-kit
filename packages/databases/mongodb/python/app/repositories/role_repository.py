from datetime import UTC, datetime

from bson import ObjectId


class MongoRoleRepository:
    """Needs the collections, set up by MongoRepository. One document for each admin."""

    def is_admin(self, user_id: str) -> bool:
        return self.admins.find_one({"_id": ObjectId(user_id)}) is not None

    def grant_admin(self, user_id: str) -> None:
        self.admins.update_one(
            {"_id": ObjectId(user_id)}, {"$setOnInsert": {"grantedAt": datetime.now(UTC)}}, upsert=True
        )

    def revoke_admin(self, user_id: str) -> None:
        self.admins.delete_one({"_id": ObjectId(user_id)})
