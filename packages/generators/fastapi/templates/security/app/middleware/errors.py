from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


def error(status: int, message: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"error": {"message": message}}, status_code=status, headers=headers)


def add_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def http_error(_request, exc: HTTPException):
        message = "Not found." if exc.status_code == 404 else str(exc.detail)
        return error(exc.status_code, message, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _exc):
        return error(400, "Invalid request.")

    # Unexpected errors: the server logs the details, clients never see internals.
    @app.exception_handler(Exception)
    async def unexpected(_request, _exc):
        return error(500, "Something went wrong.")
