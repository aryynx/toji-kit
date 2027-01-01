# #file magic-link
from typing import Annotated, Any

from fastapi import APIRouter, Body, Request, Response

from app.controllers.magic_link_controller import MagicLinkController
from app.middleware.rate_limit import RateLimit
from app.repositories.types import Repository

Payload = Annotated[Any, Body()]


def magic_link_routes(repo: Repository, mailer, app_url: str, production: bool) -> APIRouter:
    router = APIRouter()
    magic = MagicLinkController(repo, mailer, app_url, production)
    send_by_ip = RateLimit(repo, "magic", 30, 60)
    send_by_account = RateLimit(repo, "magic-account", 3, 60)
    verify_by_ip = RateLimit(repo, "magic-verify", 30, 60)

    def ip(request: Request) -> str:
        return request.client.host if request.client else ""

    @router.post("/magic-link")
    def send(request: Request, body: Payload = None):
        claimed = body.get("email") if isinstance(body, dict) else None
        send_by_ip.check(ip(request))
        send_by_account.check(f"{ip(request)} {str(claimed).lower()}")
        return magic.send(body)

    # A POST from your page, not a GET: mail scanners open links and would use the token up.
    @router.post("/magic-link/verify")
    def log_in(request: Request, response: Response, body: Payload = None):
        verify_by_ip.check(ip(request))
        return magic.log_in(response, body)

    return router
