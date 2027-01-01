# #file google
from fastapi import APIRouter, Request

from app.controllers.google_controller import GoogleController
from app.middleware.rate_limit import RateLimit
from app.repositories.types import Repository
from app.services.google_provider import GoogleConfig


def google_routes(repo: Repository, config: GoogleConfig, app_url: str, production: bool) -> APIRouter:
    router = APIRouter()
    google = GoogleController(repo, config, app_url, production)
    callback_by_ip = RateLimit(repo, "google", 30, 60)

    @router.get("/google")
    def start():
        return google.start()

    @router.get("/google/callback")
    def callback(request: Request, code: str | None = None, state: str | None = None):
        callback_by_ip.check(request.client.host if request.client else "")
        return google.callback(request, code, state)

    return router
