"""One engine shared by the resources added with "tojikit add resource". It connects on first use."""

import os
from functools import cache

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url


@cache
def engine():
    load_dotenv()
    url = make_url(os.environ["DATABASE_URL"]).set(drivername="postgresql+psycopg")
    return create_engine(url, pool_pre_ping=True)
