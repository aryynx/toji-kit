# #file email-password
from pymongo.collection import Collection


def index_reset_tokens(reset_tokens: Collection) -> None:
    reset_tokens.create_index("expiresAt", expireAfterSeconds=0)
