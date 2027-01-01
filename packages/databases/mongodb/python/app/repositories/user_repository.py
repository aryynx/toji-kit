from datetime import UTC, datetime

from pymongo.errors import DuplicateKeyError

from app.repositories.types import User


class MongoUserRepository:
    """Needs the collections, set up by MongoRepository."""

    def find_user_by_email(self, email: str) -> User | None:
        user = self.users.find_one({"email": {"$eq": email}})
        return User(str(user["_id"]), user["email"]) if user else None

    def create_user(self, email: str) -> User | None:
        try:
            result = self.users.insert_one({"email": email, "createdAt": datetime.now(UTC)})
        except DuplicateKeyError:
            return None
        return User(str(result.inserted_id), email)
