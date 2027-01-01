import uvicorn

from app.config import load_env
from app.repositories.repository import create_repository
from app.services.container import create_services
from app.main import create_app

env = load_env()
repo = create_repository(env.database_url)
repo.init()
app = create_app(
    repo,
    create_services(env),
    app_url=env.app_url,
    production=env.production,
    google=env.google,  # #google
)
uvicorn.run(app, host=env.host, port=env.port)
