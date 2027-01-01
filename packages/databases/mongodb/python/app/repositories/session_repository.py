from datetime import UTC, datetime

from bson import ObjectId

from app.repositories.types import User
from app.repositories.user_repository import to_user


class MongoSessionRepository:
    """Needs the collections, set up by MongoRepository."""

    def create_session(self, token_hash: str, user_id: str, expires_at: datetime) -> None:
        self.sessions.insert_one({"_id": token_hash, "userId": ObjectId(user_id), "expiresAt": expires_at})

    def find_session_user(self, token_hash: str) -> User | None:
        session = self.sessions.find_one({"_id": token_hash, "expiresAt": {"$gt": datetime.now(UTC)}})
        user = self.users.find_one({"_id": session["userId"]}) if session else None
        return to_user(user) if user else None

    def delete_session(self, token_hash: str) -> None:
        self.sessions.delete_one({"_id": token_hash})

    def delete_user_sessions(self, user_id: str) -> None:
        self.sessions.delete_many({"userId": ObjectId(user_id)})
