# #file email-password
from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Request

from app.controllers.verification_controller import VerificationController
from app.middleware.auth import require_auth
from app.middleware.rate_limit import RateLimit
from app.repositories.types import Repository, User

Payload = Annotated[Any, Body()]


def verification_routes(repo: Repository, mailer, app_url: str) -> APIRouter:
    router = APIRouter()
    verification = VerificationController(repo, mailer, app_url)
    current_user = require_auth(repo)
    send_by_ip = RateLimit(repo, "send-verification", 3, 60)
    verify_by_ip = RateLimit(repo, "verify", 30, 60)

    def ip(request: Request) -> str:
        return request.client.host if request.client else ""

    @router.post("/send-verification", status_code=204)
    def send(request: Request, user: Annotated[User, Depends(current_user)]):
        send_by_ip.check(ip(request))
        return verification.send(user)

    @router.post("/verify-email", status_code=204)
    def verify(request: Request, user: Annotated[User, Depends(current_user)], body: Payload = None):
        verify_by_ip.check(ip(request))
        return verification.verify(user, body)

    return router
