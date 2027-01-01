"""One client shared by the resources added with "tojikit add resource". It connects on first use."""

import os
from functools import cache

from dotenv import load_dotenv
from pymongo import MongoClient


@cache
def database():
    load_dotenv()
    client = MongoClient(os.environ["DATABASE_URL"], serverSelectionTimeoutMS=5000, tz_aware=True)
    return client.get_default_database("app")
