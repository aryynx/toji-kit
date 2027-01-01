# #file email-password|magic-link
from datetime import UTC, datetime


class MongoEmailTokenRepository:
    """Needs the collections, set up by MongoRepository."""

    def create_email_token(self, token_hash: str, subject: str, purpose: str, expires_at: datetime) -> None:
        self.email_tokens.insert_one(
            {"_id": token_hash, "subject": subject, "purpose": purpose, "expiresAt": expires_at}
        )

    def take_email_token(self, token_hash: str, purpose: str) -> str | None:
        found = self.email_tokens.find_one_and_delete(
            {"_id": token_hash, "purpose": purpose, "expiresAt": {"$gt": datetime.now(UTC)}}
        )
        return found["subject"] if found else None
