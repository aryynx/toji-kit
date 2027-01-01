# #file email-password|magic-link
from pymongo.collection import Collection


def index_email_tokens(email_tokens: Collection) -> None:
    email_tokens.create_index("expiresAt", expireAfterSeconds=0)
