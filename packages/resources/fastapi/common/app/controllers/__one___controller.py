"""Reads the input, calls a service, builds the reply."""

from typing import Any

from fastapi import Response

from app.services.__one___service import change___one__, create___one__, delete___one__, get___one__, list___many__
from app.validators.__one___validator import parse___one__, parse___one___changes, parse___one___query


class __One__Controller:
    def __init__(self, store):
        self.store = store

    def list(self, user_id: str, options: dict) -> dict:
        return list___many__(self.store, user_id, *parse___one___query(options))

    def create(self, user_id: str, body: Any) -> dict:
        return {"__one__": create___one__(self.store, user_id, parse___one__(body))}

    def show(self, user_id: str, item_id: str) -> dict:
        return {"__one__": get___one__(self.store, user_id, item_id)}

    def change(self, user_id: str, item_id: str, body: Any) -> dict:
        return {"__one__": change___one__(self.store, user_id, item_id, parse___one___changes(body))}

    def remove(self, user_id: str, item_id: str) -> Response:
        delete___one__(self.store, user_id, item_id)
        return Response(status_code=204)
