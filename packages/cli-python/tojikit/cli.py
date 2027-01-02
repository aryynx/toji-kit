"""The tojikit command for pip and uv. Behaves like the npm one."""

import argparse
import re
import sys
from pathlib import Path

from tojikit.add_resource import add_resource
from tojikit.bots import main as run_bots_command
from tojikit.generate import MANIFEST, generate

DEFAULTS = {"name": "my-app", "type": "auth", "framework": "express", "database": "postgres", "auth": "email-password"}


def _answered(question):
    """Ctrl+C answers with None."""
    answer = question.ask()
    if answer is None:
        raise KeyboardInterrupt
    return answer


def _choices(questionary, items: dict[str, dict]) -> list:
    """Everything that is planned is listed; what is not built yet cannot be picked."""
    return [
        questionary.Choice(item["label"], key, disabled="coming soon" if item.get("comingSoon") else None)
        for key, item in items.items()
    ]


def _ask(given: dict[str, str]) -> dict[str, str]:
    # Imported here: only someone answering questions needs it.
    import questionary

    answers = dict(given)
    if "name" not in answers:
        answers["name"] = _answered(questionary.text("Project name", default=DEFAULTS["name"])) or DEFAULTS["name"]
    if "type" not in answers:
        answers["type"] = _answered(
            questionary.select("What are you building?", _choices(questionary, MANIFEST["types"]))
        )
    if "framework" not in answers:
        answers["framework"] = _answered(
            questionary.select("Framework", _choices(questionary, MANIFEST["frameworks"]))
        )
    if "database" not in answers:
        choices = [questionary.Choice(label, key) for key, label in MANIFEST["databases"].items()]
        answers["database"] = _answered(questionary.select("Database", choices))
    if "auth" not in answers:
        # The usual choice starts ticked, so Enter alone gives it.
        choices = [
            questionary.Choice(label, key, checked=key == DEFAULTS["auth"]) for key, label in MANIFEST["auth"].items()
        ]
        picked = questionary.checkbox(
            "Login methods (Space to pick, Enter to confirm)",
            choices,
            validate=lambda chosen: bool(chosen) or "Pick at least one.",
        )
        answers["auth"] = ",".join(_answered(picked))
    return answers


def _next_steps(answers: dict[str, str], folder: str, language: str) -> list[str]:
    mail = " mail" if re.search("email-password|magic-link", answers["auth"]) else ""
    run = ["uv sync", "uv run python -m app"] if language == "python" else ["npm install", "npm start"]
    return [f"cd {folder}", "cp .env.example .env", f"docker compose up -d db{mail}", *run]


def _add(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(prog="tojikit add resource",
                                     description="Routes, database code and tests for one kind of record.")
    parser.add_argument("name", help="for example: note")
    parser.add_argument("fields", nargs="+", help="name:type (string, text, number, boolean), name:choice:a,b or name:ref:resource; end with ? if optional")
    args = parser.parse_args(argv)
    try:
        files = add_resource(Path.cwd(), args.name, args.fields)
    except ValueError as error:
        sys.exit(str(error))
    listed = "\n".join(f"  {file}" for file in files)
    print(f"\nAdded {args.name}:\n{listed}\n\nRestart the app to use it. Each user sees only their own.\n")


def main(argv: list[str] | None = None) -> None:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["bots"]:
        return run_bots_command(argv[1:])
    if argv[:2] == ["add", "resource"]:
        return _add(argv[2:])
    parser = argparse.ArgumentParser(prog="tojikit", description="Create a backend you own, with login built in.",
                                     epilog="Send simulated users through a running app: tojikit bots --help")
    parser.add_argument("name", nargs="?", help="folder to create")
    parser.add_argument("--type", help="auth or crm (more coming soon)")
    parser.add_argument("--framework", help="express or fastapi")
    parser.add_argument("--database", help=" or ".join(MANIFEST["databases"]))
    parser.add_argument("--auth", help="any of email-password, google, magic-link, separated by commas")
    parser.add_argument("-y", "--yes", action="store_true", help="ask nothing and use the defaults")
    parser.add_argument("-V", "--version", action="version", version=MANIFEST["version"])
    args = parser.parse_args(argv)
    given = {key: value for key, value in vars(args).items() if key in DEFAULTS and value}

    try:
        # Without a terminal to ask in, use the defaults.
        answers = {**DEFAULTS, **given} if args.yes or not sys.stdin.isatty() else _ask(given)
        kind = MANIFEST["types"].get(answers["type"])
        if not kind:
            raise ValueError(f'Unknown type "{answers["type"]}". Choose: {", ".join(MANIFEST["types"])}.')
        if kind.get("comingSoon"):
            raise ValueError(f"{kind['label']} is coming soon. Choose auth or crm for now.")
        framework = MANIFEST["frameworks"].get(answers["framework"], {})
        if framework.get("comingSoon"):
            raise ValueError(f"{framework['label']} is coming soon. Choose express or fastapi for now.")
        out = generate(answers["framework"], answers["database"], answers["name"], answers["auth"], answers["type"])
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
