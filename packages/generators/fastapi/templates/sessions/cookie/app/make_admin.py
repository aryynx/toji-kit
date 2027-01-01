"""uv run python -m app.make_admin you@example.com [--remove]"""

import sys

from app.config import load_env
from app.repositories.repository import create_repository
from app.services.admin_service import make_admin, remove_admin


def main() -> None:
    args = sys.argv[1:]
    if len(args) not in (1, 2) or (len(args) == 2 and args[1] != "--remove"):
        sys.exit("Use: python -m app.make_admin <email> [--remove]")
    email, removing = args[0], len(args) == 2
    repo = create_repository(load_env().database_url)
    repo.init()
    try:
        (remove_admin if removing else make_admin)(repo, email)
    except ValueError as error:
        sys.exit(str(error))
    print(f"{email} is no longer an admin." if removing else f"{email} is now an admin. They need to log in again.")


main()
