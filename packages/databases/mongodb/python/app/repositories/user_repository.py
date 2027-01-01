from datetime import UTC, datetime

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from app.repositories.types import StoredUser, User


class MongoUserRepository:
    """Needs the collections, set up by MongoRepository."""

    def create_user(self, email: str, password_hash: str) -> User | None:
        try:
            result = self.users.insert_one(
                {"email": email, "passwordHash": password_hash, "createdAt": datetime.now(UTC)}
            )
        except DuplicateKeyError:
            return None
        return User(str(result.inserted_id), email)

    def find_user_by_email(self, email: str) -> StoredUser | None:
        user = self.users.find_one({"email": {"$eq": email}})
        return StoredUser(str(user["_id"]), user["email"], user["passwordHash"]) if user else None

    def update_password(self, user_id: str, password_hash: str) -> None:
        self.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"passwordHash": password_hash}})
