"""Counts live in the database, so the limit holds across restarts and behind a load balancer."""

import hashlib
import math
from datetime import UTC, datetime

from starlette.exceptions import HTTPException

from app.repositories.types import RateLimitRepository


class RateLimit:
    def __init__(self, repo: RateLimitRepository, name: str, maximum: int, window_seconds: int):
        self.repo = repo
        self.name = name
        self.maximum = maximum
        self.window = window_seconds

    def check(self, key: str) -> None:
        # Hashed, so emails and addresses are not stored.
        hashed = hashlib.sha256(f"{self.name}\n{key}".encode()).hexdigest()
        count, reset_at = self.repo.hit(hashed, self.window)
        if count > self.maximum:
            wait = max(1, math.ceil((reset_at - datetime.now(UTC)).total_seconds()))
            raise HTTPException(
                429, "Too many attempts. Wait a minute and try again.", headers={"Retry-After": str(wait)}
            )
