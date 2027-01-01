from datetime import UTC, datetime

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from app.repositories.types import User


def to_user(user: dict) -> User:
    return User(str(user["_id"]), user["email"], bool(user.get("verified")))


class MongoUserRepository:
    """Needs the collections, set up by MongoRepository."""

    def find_user_by_email(self, email: str) -> User | None:
        user = self.users.find_one({"email": {"$eq": email}})
        return to_user(user) if user else None

    def create_user(self, email: str) -> User | None:
        try:
            result = self.users.insert_one({"email": email, "verified": False, "createdAt": datetime.now(UTC)})
        except DuplicateKeyError:
            return None
        return User(str(result.inserted_id), email, False)

    def mark_email_verified(self, user_id: str) -> None:
        self.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"verified": True}})

    # #if google|magic-link
    def claim_account(self, user_id: str) -> None:
        owner = ObjectId(user_id)
        if not self.users.find_one({"_id": owner, "verified": {"$ne": True}}):
            return
        # Removed first and marked last: if this stops halfway, the next sign-in does it again.
        self.passwords.delete_one({"_id": owner})  # #email-password
        self.email_tokens.delete_many({"subject": user_id})  # #email-password
        self.sessions.delete_many({"userId": owner})
        self.mark_email_verified(user_id)
    # #endif
