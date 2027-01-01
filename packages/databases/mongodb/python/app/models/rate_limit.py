from pymongo.collection import Collection


def index_rate_limits(rate_limits: Collection) -> None:
    rate_limits.create_index("resetAt", expireAfterSeconds=0)
