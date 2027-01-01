# #file email-password
from bson import ObjectId

from app.repositories.types import StoredUser, User


class MongoPasswordRepository:
    """Needs the collections, set up by MongoRepository. Uses the user repository beside it."""

    def create_user_with_password(self, email: str, password_hash: str) -> User | None:
        user = self.create_user(email)
        # If this write is lost, "forgot password" sets the password again.
        if user:
            self.set_password(user.id, password_hash)
        return user

    def find_credentials(self, email: str) -> StoredUser | None:
        user = self.find_user_by_email(email)
        found = self.passwords.find_one({"_id": ObjectId(user.id)}) if user else None
        return StoredUser(user.id, user.email, user.verified, found["passwordHash"]) if found else None

    def set_password(self, user_id: str, password_hash: str) -> None:
        self.passwords.update_one({"_id": ObjectId(user_id)}, {"$set": {"passwordHash": password_hash}}, upsert=True)
