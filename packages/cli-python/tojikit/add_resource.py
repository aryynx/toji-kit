"""The Python copy of packages/core/generator/add-resource.ts. tests/resource.test.ts checks both make identical files."""

import json
import re
from pathlib import Path

from tojikit.generate import PACKAGES

TEMPLATES = PACKAGES / "resources"
NAME = re.compile(r"[a-z][a-z0-9_]{0,30}")


def _plural(word: str) -> str:
    if re.search(r"[^aeiou]y\Z", word):
        return f"{word[:-1]}ies"
    return f"{word}es" if re.search(r"(s|x|ch|sh)\Z", word) else f"{word}s"


def _pascal(word: str) -> str:
    return "".join(part[:1].upper() + part[1:] for part in word.split("_"))


def _read(path: Path) -> str:
    return path.read_bytes().decode("utf-8").replace("\r\n", "\n") if path.is_file() else ""


def _detect(app: Path) -> tuple[str, str]:
    node = _read(app / "package.json")
    python = _read(app / "pyproject.toml")
    if '"express"' in node and (app / "src/middleware/auth.ts").is_file():
        return "express", "postgres" if '"pg"' in node else "mongodb"
    if "fastapi" in python and (app / "app/middleware/auth.py").is_file():
        return "fastapi", "postgres" if "psycopg" in python else "mongodb"
    raise ValueError("Run this inside an Express or FastAPI app made by tojikit.")


def _register(text: str, marker: str, import_line: str, route_line: str) -> str:
    """Adds the import and the route line to the app's entry file."""
    lines = text.split("\n")
    at = next((index for index, line in enumerate(lines) if marker in line), None)
    if at is None:
        raise ValueError(f'Could not find the "{marker}" comment. Put it back above your routes and try again.')
    lines.insert(at + 1, route_line)
    prefix = "from app." if import_line.startswith("from ") else "import "
    last = max((index for index, line in enumerate(lines) if line.startswith(prefix)), default=-1)
    lines.insert(last + 1, import_line)
    return "\n".join(lines)


def add_resource(app: Path, one: str, given_fields: list[str]) -> list[str]:
    rules = json.loads(_read(TEMPLATES / "resource.json"))
    if not NAME.fullmatch(one):
        raise ValueError(f'"{one}" is not a usable name. Use small letters, digits and _, like blog_post.')
    if one in rules["reservedResources"]:
        raise ValueError(f'"{one}" is already used by the app. Choose another name.')
    if not given_fields:
        raise ValueError("Give at least one field, like title:string.")

    fields = []
    for given in given_fields:
        field, *rest = given.split(":")
        kind = rest[0] if rest else "string"
        if not NAME.fullmatch(field) or len(rest) > 1:
            raise ValueError(f'"{given}" is not a field. Write it as name:type.')
        if field in rules["reservedFields"]:
            raise ValueError(f'"{field}" cannot be a field name.')
        if kind not in rules["types"]:
            raise ValueError(f'Unknown type "{kind}". Choose: {", ".join(rules["types"])}.')
        fields.append({"field": field, **rules["types"][kind]})
    if len({item["field"] for item in fields}) != len(fields):
        raise ValueError("A field is listed twice.")

    framework, database = _detect(app)
    many = _plural(one)
    pascal = _pascal(one)
    camel = pascal[:1].lower() + pascal[1:]
    names = {"__MANY__": many.upper(), "__Many__": _pascal(many), "__many__": many,
             "__One__": pascal, "__camel__": camel, "__one__": one}

    def fill(text: str) -> str:
        for key, value in names.items():
            text = text.replace(key, value)
        return text

    def repeat(match: re.Match) -> str:
        indent, body = match[1], match[2]
        lines = []
        for item in fields:
            line = body
            for key, value in item.items():
                line = line.replace(f"__{key}__", value)
            lines.append(indent + line)
        return "\n".join(lines)

    # Everything is worked out before anything is written, so a mistake leaves the app untouched.
    writes: dict[str, str] = {}
    for layer in ["common", database]:
        root = TEMPLATES / framework / layer
        for source in sorted(root.rglob("*")):
            if source.suffix not in (".ts", ".py") or not source.is_file():
                continue
            target = fill(source.relative_to(root).as_posix())
            if (app / target).exists():
                if re.search(r"/database\.(ts|py)\Z", target):
                    continue
                raise ValueError(f'{target} already exists. Is "{one}" added already?')
            writes[target] = fill(re.sub(r"(?m)^([ \t]*)@each (.*)$", repeat, _read(source)))

    node = framework == "express"
    entry = "src/app.ts" if node else "app/main.py"
    text = _read(app / entry)
    writes[entry] = (
        _register(text, "Add your own routes here", f'import {{ {camel}Routes }} from "./routes/{one}.routes.ts";',
                  f'  app.use("/{many}", {camel}Routes(repo));')
        if node
        else _register(text, "Add your own routers here", f"from app.routes.{one}_routes import {one}_routes",
                       f'    app.include_router({one}_routes(repo), prefix="/{many}")')
    )

    for target, content in writes.items():
        (app / target).parent.mkdir(parents=True, exist_ok=True)
        (app / target).write_bytes(content.encode("utf-8"))
    return sorted(writes)
