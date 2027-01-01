from pymongo.collection import Collection


def index_users(users: Collection) -> None:
    users.create_index("email", unique=True)
