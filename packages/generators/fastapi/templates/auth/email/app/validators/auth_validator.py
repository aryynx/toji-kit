from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.exceptions import HTTPException

Email = Annotated[str, Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
Password = Annotated[str, Field(min_length=8, max_length=128)]  # #email-password


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class EmailOnly(Strict):
    email: Email


class Token(Strict):
    token: str = Field(min_length=20, max_length=100)


# #if email-password
class Credentials(Strict):
    email: Email
    password: Password


class Reset(Strict):
    token: str = Field(min_length=20, max_length=100)
    password: Password


# #endif
def _parse(model: type[Strict], body: Any, message: str):
    try:
        return model.model_validate(body)
    except ValidationError:
        raise HTTPException(400, message) from None


def parse_email(body: Any) -> str:
    return _parse(EmailOnly, body, "Enter a valid email.").email.lower()


def parse_token(body: Any) -> str:
    return _parse(Token, body, "Enter the code from the email.").token


# #if email-password
def parse_credentials(body: Any) -> tuple[str, str]:
    data = _parse(Credentials, body, "Enter a valid email and a password of 8 to 128 characters.")
    return data.email.lower(), data.password


def parse_reset(body: Any) -> tuple[str, str]:
    data = _parse(Reset, body, "Enter the reset code and a password of 8 to 128 characters.")
    return data.token, data.password
# #endif
