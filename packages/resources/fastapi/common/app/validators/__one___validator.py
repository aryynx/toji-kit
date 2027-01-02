@if choice
from typing import Annotated, Any, Literal
@end
@if nochoice
from typing import Annotated, Any
@end

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.exceptions import HTTPException

MESSAGE = "Check the fields of the __one__."


class __One__Input(BaseModel):
    # Unknown fields are refused, so a request can never choose the id or the owner.
    model_config = ConfigDict(extra="forbid", strict=True)

    @each __field__: __py____default__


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


class __One__Query(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limit: int = Field(100, ge=1, le=100)
    after: str | None = Field(None, pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
    @filter __field__: __filter__ | None = None


def parse___one___query(options: dict) -> tuple[int, str | None, dict]:
    try:
        query = __One__Query.model_validate(options)
    except ValidationError:
        raise HTTPException(400, "Check the search options.") from None
    filters = query.model_dump(exclude={"limit", "after"}, exclude_none=True)
    return query.limit, query.after, filters
