import uvicorn

from app.config import load_env
from app.repositories.repository import create_repository
from app.services.mail_service import Mailer
from app.main import create_app

env = load_env()
repo = create_repository(env.database_url)
repo.init()
app = create_app(repo, Mailer(env.smtp_url, env.mail_from), app_url=env.app_url, production=env.production)
uvicorn.run(app, host=env.host, port=env.port)
