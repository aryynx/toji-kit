from pymongo.collection import Collection


def index_sessions(sessions: Collection) -> None:
    sessions.create_index("userId")
    # MongoDB removes expired documents by itself.
    sessions.create_index("expiresAt", expireAfterSeconds=0)
