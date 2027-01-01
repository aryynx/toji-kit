"""The tojikit command for pip and uv. Behaves like the npm one."""

import argparse
import sys
from pathlib import Path

from tojikit.bots import main as run_bots_command
from tojikit.generate import MANIFEST, generate

DEFAULTS = {"name": "my-app", "framework": "express", "database": "postgres", "auth": "email-password"}


def _choose(message: str, options: dict[str, str]) -> str:
    keys = list(options)
    print(f"\n{message}")
    for number, label in enumerate(options.values(), 1):
        print(f"  {number}) {label}")
    while True:
        answer = input(f"Choose 1-{len(keys)} [1]: ").strip() or "1"
        if answer.isdigit() and 1 <= int(answer) <= len(keys):
            return keys[int(answer) - 1]


def _ask(given: dict[str, str]) -> dict[str, str]:
    frameworks = MANIFEST["frameworks"]
    ready = {key: item["label"] for key, item in frameworks.items() if not item.get("comingSoon")}
    soon = " and ".join(item["label"] for item in frameworks.values() if item.get("comingSoon"))
    answers = dict(given)
    if "name" not in answers:
        answers["name"] = input(f"Project name [{DEFAULTS['name']}]: ").strip() or DEFAULTS["name"]
    if "framework" not in answers:
        answers["framework"] = _choose(f"Framework ({soon} coming soon)", ready)
    if "database" not in answers:
        answers["database"] = _choose("Database", MANIFEST["databases"])
    if "auth" not in answers:
        answers["auth"] = _choose("Login", MANIFEST["auth"])
    return answers


def _next_steps(answers: dict[str, str], folder: str, language: str) -> list[str]:
    mail = " mail" if "email-password" in answers["auth"] else ""
    run = ["uv sync", "uv run python -m app"] if language == "python" else ["npm install", "npm start"]
    return [f"cd {folder}", "cp .env.example .env", f"docker compose up -d db{mail}", *run]


def main(argv: list[str] | None = None) -> None:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["bots"]:
        return run_bots_command(argv[1:])
    parser = argparse.ArgumentParser(prog="tojikit", description="Create a backend you own, with login built in.",
                                     epilog="Send simulated users through a running app: tojikit bots --help")
    parser.add_argument("name", nargs="?", help="folder to create")
    parser.add_argument("--framework", help="express or fastapi")
    parser.add_argument("--database", help=" or ".join(MANIFEST["databases"]))
    parser.add_argument("--auth", help="email-password, google or email-password,google")
    parser.add_argument("-y", "--yes", action="store_true", help="ask nothing and use the defaults")
    parser.add_argument("-V", "--version", action="version", version=MANIFEST["version"])
    args = parser.parse_args(argv)
    given = {key: value for key, value in vars(args).items() if key in DEFAULTS and value}

    try:
        # Without a terminal to ask in, use the defaults.
        answers = {**DEFAULTS, **given} if args.yes or not sys.stdin.isatty() else _ask(given)
        framework = MANIFEST["frameworks"].get(answers["framework"], {})
        if framework.get("comingSoon"):
            raise ValueError(f"{framework['label']} is coming soon. Choose express or fastapi for now.")
        out = generate(answers["framework"], answers["database"], answers["name"], answers["auth"])
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nNothing was created.")
    except ValueError as error:
        sys.exit(str(error))

    folder = str(out.relative_to(Path.cwd())) if out.is_relative_to(Path.cwd()) else str(out)
    print(f"\nCreated {out}\n\nNext:")
    for step in _next_steps(answers, folder, framework["language"]):
        print(f"  {step}")
    print()
    if framework["language"] == "node":
        print("The app needs Node.js 24.7 or newer.\n")
    if "google" in answers["auth"]:
        print("Before starting, put your Google client ID and secret in .env (see the comments there).\n")
