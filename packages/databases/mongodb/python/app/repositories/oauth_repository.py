# #file google
from bson import ObjectId

from app.repositories.types import User
from app.repositories.user_repository import to_user


class MongoOAuthRepository:
    """Needs the collections, set up by MongoRepository."""

    def find_user_by_oauth(self, provider: str, subject: str) -> User | None:
        account = self.oauth_accounts.find_one({"_id": f"{provider}:{subject}"})
        user = self.users.find_one({"_id": account["userId"]}) if account else None
        return to_user(user) if user else None

    def link_oauth(self, provider: str, subject: str, user_id: str) -> None:
        self.oauth_accounts.update_one(
            {"_id": f"{provider}:{subject}"}, {"$setOnInsert": {"userId": ObjectId(user_id)}}, upsert=True
        )
