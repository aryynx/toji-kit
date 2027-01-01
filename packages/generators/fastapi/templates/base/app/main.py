from fastapi import FastAPI

from app.middleware.errors import add_error_handlers
from app.middleware.security import SecurityMiddleware
from app.repositories.types import Repository
from app.routes.auth_routes import auth_routes  # #email-password
from app.routes.google_routes import google_routes  # #google
from app.routes.magic_link_routes import magic_link_routes  # #magic-link
from app.routes.admin_routes import admin_routes
from app.routes.session_routes import session_routes
from app.routes.verification_routes import verification_routes  # #email-password
from app.services.container import Services
from app.services.google_provider import GoogleConfig  # #google


def create_app(
    repo: Repository,
    services: Services,
    app_url: str = "http://localhost:3000",
    production: bool = False,
    google: "GoogleConfig | None" = None,  # #google
) -> FastAPI:
    # Interactive docs are off: the strict Content-Security-Policy would block them.
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)
    app.add_middleware(SecurityMiddleware)
    add_error_handlers(app)

    @app.get("/health")
    def health():
        return {"status": "ok"}

    # Add your own routers here, next to these.
    app.include_router(session_routes(repo, production), prefix="/auth")
    app.include_router(admin_routes(repo), prefix="/admin")
    app.include_router(auth_routes(repo, services.mailer, app_url, production), prefix="/auth")  # #email-password
    app.include_router(verification_routes(repo, services.mailer, app_url), prefix="/auth")  # #email-password
    app.include_router(google_routes(repo, google, app_url, production), prefix="/auth")  # #google
    app.include_router(magic_link_routes(repo, services.mailer, app_url, production), prefix="/auth")  # #magic-link
    return app
