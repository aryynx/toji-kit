"""Which URL calls what, and the checks in front of it."""

from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Request, Response

from app.controllers.auth_controller import AuthController
from app.middleware.auth import require_auth
from app.middleware.rate_limit import RateLimit
from app.repositories.types import Repository, User

Payload = Annotated[Any, Body()]


def auth_routes(repo: Repository, mailer, app_url: str, production: bool) -> APIRouter:
    router = APIRouter()
    auth = AuthController(repo, mailer, app_url, production)
    current_user = require_auth(repo)

    def limit(name: str, maximum: int) -> RateLimit:
        return RateLimit(repo, name, maximum, 60)

    register_by_ip = limit("register", 30)
    login_by_ip = limit("login", 60)
    # A much lower limit for guessing one account's password.
    login_by_account = limit("login-account", 5)
    forgot_by_ip = limit("forgot", 30)
    forgot_by_account = limit("forgot-account", 3)
    reset_by_ip = limit("reset", 30)

    def ip(request: Request) -> str:
        return request.client.host if request.client else ""

    def account(request: Request, body: Any) -> str:
        claimed = body.get("email") if isinstance(body, dict) else None
        return f"{ip(request)} {str(claimed).lower()}"

    @router.post("/register", status_code=201)
    def sign_up(request: Request, body: Payload = None):
        register_by_ip.check(ip(request))
        return auth.sign_up(body)

    @router.post("/login")
    def log_in(request: Request, response: Response, body: Payload = None):
        login_by_ip.check(ip(request))
        login_by_account.check(account(request, body))
        return auth.log_in(response, body)

    @router.post("/forgot-password")
    def forgot_password(request: Request, body: Payload = None):
        forgot_by_ip.check(ip(request))
        forgot_by_account.check(account(request, body))
        return auth.forgot_password(body)

    @router.post("/reset-password", status_code=204)
    def new_password(request: Request, body: Payload = None):
        reset_by_ip.check(ip(request))
        return auth.new_password(body)

    @router.post("/logout", status_code=204)
    def log_out(request: Request):
        return auth.log_out(request)

    @router.get("/me")
    def me(user: Annotated[User, Depends(current_user)]):
        return auth.me(user)

    return router
