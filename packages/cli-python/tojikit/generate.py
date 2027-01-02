"""The Python copy of packages/core/generator/generate.ts. tests/cli.test.ts checks both make identical files."""

import json
import re
import shutil
from pathlib import Path

_BUNDLED = Path(__file__).parent / "assets"
# In the repository the templates are used where they are.
PACKAGES = _BUNDLED if _BUNDLED.is_dir() else Path(__file__).resolve().parents[2]
MANIFEST = json.loads((PACKAGES / "core" / "generator" / "manifest.json").read_text(encoding="utf-8"))
FRAMEWORKS = MANIFEST["frameworks"]
SKIP = shutil.ignore_patterns("node_modules", "__pycache__", ".venv", ".pytest_cache")


def _read(path: Path) -> str:
    return path.read_bytes().decode("utf-8")


def _write(path: Path, text: str) -> None:
    # Bytes, so Windows does not change the line endings.
    path.write_bytes(text.encode("utf-8"))


def select(text: str, chosen: list[str]) -> str | None:
    """Keeps only what the chosen login methods need. See select() in generate.ts."""

    def wanted(tag: str) -> bool:
        return any(method in chosen for method in tag.split("|"))

    file = re.match(r"(?://|#) #file ([\w|-]+)\r?\n", text, re.ASCII)
    if file and not wanted(file[1]):
        return None
    kept: list[str] = []
    skipping = False
    for line in text[len(file[0]) if file else 0 :].split("\n"):
        block = re.fullmatch(r"\s*(?://|#) #(if|endif)(?: ([\w|-]+))?\s*", line, re.ASCII)
        if block:
            skipping = block[1] == "if" and not wanted(block[2])
            continue
        if skipping:
            continue
        tag = re.search(r"\s*(?://|#) #([\w|-]+)\r?\Z", line, re.ASCII)
        if not tag:
            kept.append(line)
        elif wanted(tag[1]):
            kept.append(line[: tag.start()])
    return re.sub(r"\n{4,}", "\n\n\n", "\n".join(kept))


def _prune(folder: Path, chosen: list[str]) -> None:
    for path in sorted(folder.iterdir()):
        if path.is_dir():
            _prune(path, chosen)
            if not any(path.iterdir()):
                path.rmdir()
            continue
        text = _read(path)
        selected = select(text.replace("\r\n", "\n"), chosen)
        if selected is None:
            path.unlink()
        elif selected != text:
            _write(path, selected)


def generate(framework: str, database: str, out: str | Path, auth: str = "email-password", type: str = "auth") -> Path:
    crm_graphql = type == "crm" and framework == "express" and database == "postgres"
    methods = list(dict.fromkeys(item.strip() for item in auth.split(",")))
    if not all(item in MANIFEST["authMethods"] for item in methods):
        raise ValueError(f'Unknown login method in "{auth}". Choose: {", ".join(MANIFEST["authMethods"])}.')
    passwords = "email-password" in methods
    magic = "magic-link" in methods
    # Both of these send email.
    mails = passwords or magic
    if framework not in FRAMEWORKS:
        raise ValueError(f'Unknown framework "{framework}". Choose: {", ".join(FRAMEWORKS)}.')
    if database not in MANIFEST["databases"]:
        raise ValueError(f'Unknown database "{database}". Choose: {", ".join(MANIFEST["databases"])}.')
    kind = MANIFEST["types"].get(type)
    if kind is None:
        raise ValueError(f'Unknown type "{type}". Choose: {", ".join(MANIFEST["types"])}.')
    if kind.get("comingSoon"):
        raise ValueError(f"{kind['label']} is coming soon. Choose auth or crm for now.")
    resources = kind.get("resources", {})
    out = Path(out).resolve()
    # Never overwrite: the folder may hold code someone has edited.
    if out.exists():
        raise ValueError(f"{out} already exists. Remove it or choose another name.")

    chosen = FRAMEWORKS[framework]
    if resources and chosen.get("comingSoon"):
        raise ValueError(f"{kind['label']} is not available for {chosen['label']} yet.")
    language, port = chosen["language"], chosen["port"]
    if magic and chosen.get("comingSoon"):
        raise ValueError(f"Magic link login is not available for {chosen['label']} yet.")
    db = json.loads(_read(PACKAGES / "databases" / database / "database.json"))

    out.mkdir(parents=True)
    templates = PACKAGES / "generators" / framework / "templates"
    layers = [*MANIFEST["coreLayers"], *(["auth/email"] if mails else []), *(f"auth/{method}" for method in methods)]
    for layer in layers:
        # Node frameworks share everything that does not touch the web framework.
        shared = [PACKAGES / "generators" / "node" / "templates"] if language == "node" else []
        for source in [*shared, templates]:
            if (source / layer).is_dir():
                shutil.copytree(source / layer, out, dirs_exist_ok=True, ignore=SKIP)
    shutil.copytree(PACKAGES / "databases" / database / db[language]["folder"], out, dirs_exist_ok=True, ignore=SKIP)
    if crm_graphql:
        shutil.copytree(templates / "crm-graphql", out, dirs_exist_ok=True, ignore=SKIP)
    _prune(out, [*methods, "crm-graphql"] if crm_graphql else methods)
    (out / "gitignore").rename(out / ".gitignore")
    (out / "dockerignore").rename(out / ".dockerignore")

    name = re.sub(r"[^a-z0-9-]", "-", out.name.lower())
    mail_packages = MANIFEST["mail"]
    if language == "node":
        manifest = json.loads(_read(out / "package.json").replace("__NAME__", name, 1))
        for key in ("dependencies", "devDependencies"):
            manifest[key] = {
                **MANIFEST["nodeBase"][key],
                **(mail_packages[key] if mails else {}),
                **chosen[key],
                **db["node"][key],
                **(MANIFEST["crmGraphql"]["dependencies"] if crm_graphql and key == "dependencies" else {}),
            }
        _write(out / "package.json", json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
        for file in ("Dockerfile", "src/config/env.ts"):
            _write(out / file, _read(out / file).replace("__PORT__", str(port)))
    else:
        items = [*MANIFEST["pythonBase"], *(MANIFEST["emailPassword"]["python"] if passwords else []), *db["python"]["dependencies"]]
        dependencies = "".join(f'\n  "{item}",' for item in items)
        text = _read(out / "pyproject.toml").replace("__NAME__", name, 1)
        _write(out / "pyproject.toml", text.replace("__DEPENDENCIES__", f"{dependencies}\n", 1))

    database_port = db["port"] + chosen["databasePortOffset"]

    def url(host: str, at: int) -> str:
        return db["url"].replace("HOST", host, 1).replace("PORT", str(at), 1)

    google = "google" in methods
    env = [
        "# Local Docker database. For Neon, MongoDB Atlas or your own server, change DATABASE_URL only.",
        f"DATABASE_URL={url('127.0.0.1', database_port)}",
        f"PORT={port}",
    ]
    if mails:
        env += [
            "# Local test mailbox (http://127.0.0.1:8025). For real email use your provider's SMTP address.",
            "SMTP_URL=smtp://127.0.0.1:1025",
            "MAIL_FROM=no-reply@example.test",
            "# Inside Docker the app uses the test mailbox. For real email there, set this one:",
            "# DOCKER_SMTP_URL=",
        ]
    if google:
        env += [
            "# Google Cloud console > Credentials > OAuth client ID (Web application). Add this redirect URI:",
            f"#   http://localhost:{port}/auth/google/callback",
            "GOOGLE_CLIENT_ID=",
            "GOOGLE_CLIENT_SECRET=",
            "# This app's own public address. Set it once deployed.",
            "# PUBLIC_URL=https://api.example.com",
        ]
    env += [
        "# Your website: links in emails open it, and Google sign-in returns to it",
        "APP_URL=http://localhost:3000",
        "HOST=127.0.0.1",
        "# production turns on the Secure cookie flag (needs HTTPS)",
        "APP_ENV=development",
        "",
    ]
    _write(out / ".env.example", "\n".join(env))

    compose = [
        "# Development setup. Change the database password before using this anywhere else.",
        "services:",
        "  db:",
        *(f"    {line}" for line in db["compose"]),
        "    ports:",
        f'      - "127.0.0.1:{database_port}:{db["port"]}"',
        "    restart: unless-stopped",
    ]
    if mails:
        compose += [
            "  mail:",
            "    image: axllent/mailpit:latest",
            "    ports:",
            '      - "127.0.0.1:1025:1025"',
            '      - "127.0.0.1:8025:8025"',
            "    restart: unless-stopped",
        ]
    compose += [
        "  app:",
        "    build: .",
        "    environment:",
        f"      DATABASE_URL: {url('db', db['port'])}",
        "      APP_ENV: development",
        # Taken from .env, never written into this file.
        "      APP_URL: ${APP_URL:-http://localhost:3000}",
    ]
    if mails:
        compose += [
            "      SMTP_URL: ${DOCKER_SMTP_URL:-smtp://mail:1025}",
            "      MAIL_FROM: ${MAIL_FROM:-no-reply@example.test}",
        ]
    if google:
        compose += [
            "      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}",
            "      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}",
            f"      PUBLIC_URL: ${{PUBLIC_URL:-http://localhost:{port}}}",
        ]
    compose += [
        "    ports:",
        f'      - "127.0.0.1:{port}:{port}"',
        "    depends_on:",
        "      db:",
        "        condition: service_healthy",
        "    restart: unless-stopped",
        "volumes:",
        "  data:",
        "",
    ]
    _write(out / "docker-compose.yml", "\n".join(compose))

    # How the app is started without Docker.
    run = "npm install\nnpm start" if language == "node" else "uv sync\nuv run python -m app"
    root = "src" if language == "node" else "app"
    register = "src/app.ts" if language == "node" else "app/main.py"
    guide = "\n".join([
        "## Where to write your code",
        "",
        f"Everything is in `{root}/`. To add a feature, work down this list.",
        "",
        "| Folder | What goes in it |",
        "|---|---|",
        "| `routes/` | Which URL calls what |",
        "| `controllers/` | Read the request, send the reply |",
        "| `services/` | Your business logic |",
        "| `models/` | Tables or collections |",
        "| `repositories/` | Database queries |",
        "| `validators/` | Rules for incoming data |",
        "| `middleware/` | Login check, rate limit, security headers, errors |",
        "| `utils/` | Small shared helpers |",
        "",
        f"Register a new route file in `{register}`.",
        "",
    ])
    mail = " mail" if mails else ""
    intro = f"{kind['label']} with login by" if resources else "Login with"
    usage = "\n" + _read(out / "README.md") if crm_graphql else ""
    _write(
        out / "README.md",
        f"# {name}\n\n{intro} {' and '.join(methods)}, using {framework} and {database}.\n\n"
        f"```sh\ncp .env.example .env\ndocker compose up -d db{mail}\n{run}\n```\n\n"
        f"Or run everything in Docker: `docker compose up --build`.\n\n{guide}{usage}",
    )
    # The app type's records, each written the same way "tojikit add resource" writes one.
    if resources:
        # Imported here: add_resource reads the template folder from this module.
        from tojikit.add_resource import add_resource

        for resource, fields in resources.items():
            add_resource(out, resource, fields.split(" "))
    return out
