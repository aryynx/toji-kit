"""The Python copy of packages/core/generator/add-resource.ts. tests/resource.test.ts checks both make identical files."""

import json
import re
from pathlib import Path

from tojikit.generate import PACKAGES

TEMPLATES = PACKAGES / "resources"
NAME = re.compile(r"[a-z][a-z0-9_]{0,30}")
UUID = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"


def _plural(word: str) -> str:
    if re.search(r"[^aeiou]y\Z", word):
        return f"{word[:-1]}ies"
    return f"{word}es" if re.search(r"(s|x|ch|sh)\Z", word) else f"{word}s"


def _pascal(word: str) -> str:
    return "".join(part[:1].upper() + part[1:] for part in word.split("_"))


def _describe(given: str, one: str, rules: dict) -> dict[str, str]:
    """Turns "name:type", "stage:choice:a,b" or "company_id:ref:company" into what the templates need."""
    field, *rest = re.sub(r"\?\Z", "", given).split(":")
    kind = rest[0] if rest else "string"
    argument = rest[1] if len(rest) > 1 else None
    if not NAME.fullmatch(field) or len(rest) > 2 or (kind in ("choice", "ref")) != (argument is not None):
        raise ValueError(f'"{given}" is not a field. Write name:type, name:choice:a,b or name:ref:resource.')
    if field in rules["reservedFields"]:
        raise ValueError(f'"{field}" cannot be a field name.')
    # A link can always be empty, so deleting what it points at never deletes this record.
    optional = given.endswith("?") or kind == "ref"
    check = ""
    if kind == "choice":
        values = argument.split(",")
        if not all(NAME.fullmatch(value) for value in values) or len(set(values)) != len(values):
            raise ValueError(f'"{given}": list different choices made of small letters, digits and _.')
        quoted = ", ".join(f'"{value}"' for value in values)
        listed = ", ".join(f"'{value}'" for value in values)
        check = f'"{field}" IN ({listed})'
        spec = {"sql": "text", "zod": f"z.enum([{quoted}])", "ts": " | ".join(f'"{value}"' for value in values),
                "py": f"Literal[{quoted}]", "column": "Text", "tsSample": f'"{values[0]}"', "pySample": f'"{values[0]}"'}
    elif kind == "ref":
        if not NAME.fullmatch(argument) or argument == one:
            raise ValueError(f'"{given}" must name another resource.')
        spec = {"sql": "uuid", "zod": f"z.string().regex(/{UUID}/)", "ts": "string",
                "py": f'Annotated[str, Field(pattern=r"{UUID}")]', "column": "Uuid", "tsSample": "null", "pySample": "None"}
    else:
        if kind not in rules["types"]:
            raise ValueError(f'Unknown type "{kind}". Choose: {", ".join([*rules["types"], "choice", "ref"])}.')
        spec = rules["types"][kind]
    target = _plural(argument) if kind == "ref" else ""
    constraint = f" CHECK ({check})" if check else ""
    return {
        "field": field,
        "kind": kind,
        "optional": "yes" if optional else "",
        "sql": f"{spec['sql']}{'' if optional else ' NOT NULL'}{constraint}",
        "zod": f"{spec['zod']}.nullable().optional()" if optional else spec["zod"],
        "filter": spec["zod"],
        "pyfilter": spec["py"],
        "ts": f"{spec['ts']} | null" if optional else spec["ts"],
        "mark": "?" if optional else "",
        "py": f"{spec['py']} | None" if optional else spec["py"],
        "default": " = None" if optional else "",
        "column": spec["column"],
        "nullable": "True" if optional else "False",
        "pycheck": check.replace('"', '\\"'),
        "tsSample": spec["tsSample"],
        "pySample": spec["pySample"],
        "target": target,
        "targetOne": argument if kind == "ref" else "",
        "TARGET": target.upper(),
    }


def _fields_for(marker: str, fields: list[dict]) -> list[dict]:
    """Which fields each marker in a template repeats over."""
    if marker in ("ref", "choice"):
        return [item for item in fields if item["kind"] == marker]
    if marker == "filter":
        return [item for item in fields if item["kind"] in ("ref", "choice")]
    if marker == "optional":
        return [item for item in fields if item["optional"]]
    if marker == "target":
        return list({item["target"]: item for item in fields if item["kind"] == "ref"}.values())
    return fields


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

    fields = [_describe(given, one, rules) for given in given_fields]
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

    def block(match: re.Match) -> str:
        return match[3] if bool(_fields_for(match[2], fields)) != bool(match[1]) else ""

    def repeat(match: re.Match) -> str:
        indent, marker, body = match[1], match[2], match[3]
        lines = []
        for item in _fields_for(marker, fields):
            line = body
            for key, value in item.items():
                line = line.replace(f"__{key}__", value)
            lines.append(f"{indent}{line}\n")
        return "".join(lines)

    def expand(text: str) -> str:
        text = re.sub(r"(?ms)^@if (no)?(\w+)\n(.*?)^@end\n", block, text)
        text = re.sub(r"(?m)^([ \t]*)@(each|ref|choice|filter|optional|target) (.*)\n", repeat, text)
        return re.sub(r"\n{4,}", "\n\n\n", text)

    for item in _fields_for("target", fields):
        one_of = item["targetOne"]
        file = f"src/repositories/{one_of}.repository.ts" if framework == "express" else f"app/repositories/{one_of}_repository.py"
        if not (app / file).is_file():
            raise ValueError(f'Add "{one_of}" first: nothing to link to yet.')

    # Everything is worked out before anything is written, so a mistake leaves the app untouched.
    writes: dict[str, str] = {}
    for layer in ["common", database]:
        root = TEMPLATES / framework / layer
        for source in sorted(root.rglob("*")):
            if source.suffix not in (".ts", ".py") or not source.is_file():
                continue
            target = fill(source.relative_to(root).as_posix())
            if (app / target).exists():
                if re.search(r"/(database|links)\.(ts|py)\Z", target):
                    continue
                raise ValueError(f'{target} already exists. Is "{one}" added already?')
            template = _read(source)
            if target.endswith(".py"):
                template = template.replace("__filter__", "__pyfilter__")
            writes[target] = fill(expand(template))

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
