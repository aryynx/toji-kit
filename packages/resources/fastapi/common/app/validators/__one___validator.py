from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.exceptions import HTTPException

MESSAGE = "Check the fields of the __one__."


class __One__Input(BaseModel):
    # Unknown fields are refused, so a request can never choose the id or the owner.
    model_config = ConfigDict(extra="forbid", strict=True)

    @each __field__: __py__


class __One__Changes(__One__Input):
    @each __field__: __py__ = None


def parse___one__(body: Any) -> dict:
    try:
        return __One__Input.model_validate(body).model_dump()
    except ValidationError:
        raise HTTPException(400, MESSAGE) from None


def parse___one___changes(body: Any) -> dict:
    try:
        changes = __One__Changes.model_validate(body).model_dump(exclude_unset=True)
    except ValidationError:
        raise HTTPException(400, MESSAGE) from None
    if not changes:
        raise HTTPException(400, MESSAGE)
    return changes
