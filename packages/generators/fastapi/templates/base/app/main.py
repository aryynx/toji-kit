from fastapi import FastAPI

from app.middleware.errors import add_error_handlers
from app.middleware.security import SecurityMiddleware
from app.repositories.types import Repository
from app.routes.auth_routes import auth_routes


def create_app(repo: Repository, mailer, app_url: str = "http://localhost:3000", production: bool = False) -> FastAPI:
    # Interactive docs are off: the strict Content-Security-Policy would block them.
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)
    app.add_middleware(SecurityMiddleware)
    add_error_handlers(app)

    @app.get("/health")
    def health():
        return {"status": "ok"}

    # Add your own routers here, next to this one.
    app.include_router(auth_routes(repo, mailer, app_url, production), prefix="/auth")
    return app
