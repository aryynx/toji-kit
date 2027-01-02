// "tojikit add resource": writes the files for one new kind of record into an app tojikit generated.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATES = fileURLToPath(new URL("../../resources", import.meta.url));

interface Type {
  sql: string;
  zod: string;
  ts: string;
  py: string;
  column: string;
  tsSample: string;
  pySample: string;
}

const NAME = /^[a-z][a-z0-9_]{0,30}$/;
const UUID = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";

interface Rules {
  types: Record<string, Type>;
  reservedResources: string[];
  reservedFields: string[];
}

type Field = Record<string, string>;

/** Turns "name:type", "stage:choice:a,b" or "company_id:ref:company" into what the templates need. A final ? is optional. */
function describe(given: string, one: string, rules: Rules): Field {
  const [field, type = "string", argument, ...rest] = given.replace(/\?$/, "").split(":");
  const takesArgument = type === "choice" || type === "ref";
  if (!NAME.test(field) || rest.length || takesArgument !== (argument !== undefined)) {
    throw new Error(`"${given}" is not a field. Write name:type, name:choice:a,b or name:ref:resource.`);
  }
  if (rules.reservedFields.includes(field)) throw new Error(`"${field}" cannot be a field name.`);
  // A link can always be empty, so deleting what it points at never deletes this record.
  const optional = given.endsWith("?") || type === "ref";
  let spec: Type;
  let check = "";
  if (type === "choice") {
    const values = argument.split(",");
    if (!values.every((value) => NAME.test(value)) || new Set(values).size !== values.length) {
      throw new Error(`"${given}": list different choices made of small letters, digits and _.`);
    }
    const quoted = values.map((value) => `"${value}"`).join(", ");
    check = `"${field}" IN (${values.map((value) => `'${value}'`).join(", ")})`;
    spec = { sql: "text", zod: `z.enum([${quoted}])`, ts: values.map((value) => `"${value}"`).join(" | "), py: `Literal[${quoted}]`, column: "Text", tsSample: `"${values[0]}"`, pySample: `"${values[0]}"` };
  } else if (type === "ref") {
    if (!NAME.test(argument) || argument === one) throw new Error(`"${given}" must name another resource.`);
    spec = { sql: "uuid", zod: `z.string().regex(/${UUID}/)`, ts: "string", py: `Annotated[str, Field(pattern=r"${UUID}")]`, column: "Uuid", tsSample: "null", pySample: "None" };
  } else {
    if (!Object.hasOwn(rules.types, type)) {
      throw new Error(`Unknown type "${type}". Choose: ${[...Object.keys(rules.types), "choice", "ref"].join(", ")}.`);
    }
    spec = rules.types[type];
  }
  const target = type === "ref" ? plural(argument) : "";
  return {
    field,
    kind: type,
    optional: optional ? "yes" : "",
    sql: `${spec.sql}${optional ? "" : " NOT NULL"}${check ? ` CHECK (${check})` : ""}`,
    zod: optional ? `${spec.zod}.nullable().optional()` : spec.zod,
    filter: spec.zod,
    pyfilter: spec.py,
    ts: optional ? `${spec.ts} | null` : spec.ts,
    mark: optional ? "?" : "",
    py: optional ? `${spec.py} | None` : spec.py,
    default: optional ? " = None" : "",
    column: spec.column,
    nullable: optional ? "True" : "False",
    pycheck: check.replaceAll('"', '\\"'),
    tsSample: spec.tsSample,
    pySample: spec.pySample,
    target,
    targetOne: type === "ref" ? argument : "",
    TARGET: target.toUpperCase(),
  };
}

/** Which lines of a template each marker repeats over. */
function fieldsFor(marker: string, fields: Field[]): Field[] {
  if (marker === "ref") return fields.filter((item) => item.kind === "ref");
  if (marker === "choice") return fields.filter((item) => item.kind === "choice");
  if (marker === "filter") return fields.filter((item) => item.kind === "ref" || item.kind === "choice");
  if (marker === "optional") return fields.filter((item) => item.optional);
  // Once for each resource linked to, however many fields link to it.
  if (marker === "target") return [...new Map(fields.filter((item) => item.kind === "ref").map((item) => [item.target, item])).values()];
  return fields;
}

function plural(word: string): string {
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

const pascal = (word: string) => word.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");

function detect(app: string): { framework: "express" | "fastapi"; database: "postgres" | "mongodb" } {
  const read = (file: string) => (existsSync(join(app, file)) ? readFileSync(join(app, file), "utf8") : "");
  const node = read("package.json");
  const python = read("pyproject.toml");
  if (node.includes('"express"') && existsSync(join(app, "src/middleware/auth.ts"))) {
    return { framework: "express", database: node.includes('"pg"') ? "postgres" : "mongodb" };
  }
  if (python.includes("fastapi") && existsSync(join(app, "app/middleware/auth.py"))) {
    return { framework: "fastapi", database: python.includes("psycopg") ? "postgres" : "mongodb" };
  }
  throw new Error("Run this inside an Express or FastAPI app made by tojikit.");
}

/** Adds the import and the route line to the app's entry file. */
function register(text: string, marker: string, importLine: string, routeLine: string): string {
  const lines = text.split("\n");
  const at = lines.findIndex((line) => line.includes(marker));
  if (at === -1) throw new Error(`Could not find the "${marker}" comment. Put it back above your routes and try again.`);
  lines.splice(at + 1, 0, routeLine);
  const prefix = importLine.startsWith("from ") ? "from app." : "import ";
  const last = lines.findLastIndex((line) => line.startsWith(prefix));
  lines.splice(last + 1, 0, importLine);
  return lines.join("\n");
}

export function addResource(options: { app: string; name: string; fields: string[] }): string[] {
  const { app, name: one } = options;
  const rules = JSON.parse(readFileSync(join(TEMPLATES, "resource.json"), "utf8")) as Rules;
  if (!NAME.test(one)) throw new Error(`"${one}" is not a usable name. Use small letters, digits and _, like blog_post.`);
  if (rules.reservedResources.includes(one)) throw new Error(`"${one}" is already used by the app. Choose another name.`);
  if (options.fields.length === 0) throw new Error("Give at least one field, like title:string.");

  const fields = options.fields.map((given) => describe(given, one, rules));
  if (new Set(fields.map((item) => item.field)).size !== fields.length) throw new Error("A field is listed twice.");

  const { framework, database } = detect(app);
  const many = plural(one);
  const names: Record<string, string> = {
    __MANY__: many.toUpperCase(),
    __Many__: pascal(many),
    __many__: many,
    __One__: pascal(one),
    __camel__: pascal(one).charAt(0).toLowerCase() + pascal(one).slice(1),
    __one__: one,
  };
  const fill = (text: string) => Object.entries(names).reduce((all, [key, value]) => all.replaceAll(key, value), text);
  // "@if ref ... @end" stays only when there is such a field. A line starting "@each ", "@ref " and so on is repeated.
  const expand = (text: string) =>
    text
      .replace(/^@if (no)?(\w+)\n([\s\S]*?)^@end\n/gm, (_block, not: string | undefined, marker: string, body: string) =>
        (fieldsFor(marker, fields).length > 0) !== Boolean(not) ? body : "",
      )
      .replace(/^([ \t]*)@(each|ref|choice|filter|optional|target) (.*)\n/gm, (_line, indent: string, marker: string, body: string) =>
        fieldsFor(marker, fields)
          .map((item) => `${indent}${Object.entries(item).reduce((all, [key, value]) => all.replaceAll(`__${key}__`, () => value), body)}\n`)
          .join(""),
      )
      .replace(/\n{4,}/g, "\n\n\n");

  for (const item of fieldsFor("target", fields)) {
    const file = framework === "express" ? `src/repositories/${item.targetOne}.repository.ts` : `app/repositories/${item.targetOne}_repository.py`;
    if (!existsSync(join(app, file))) throw new Error(`Add "${item.targetOne}" first: nothing to link to yet.`);
  }

  // Everything is worked out before anything is written, so a mistake leaves the app untouched.
  const writes = new Map<string, string>();
  for (const layer of ["common", database]) {
    const root = join(TEMPLATES, framework, layer);
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(ts|py)$/.test(entry.name)) continue;
      const source = join(entry.parentPath, entry.name);
      const target = fill(relative(root, source).replaceAll("\\", "/"));
      const shared = /\/(database|links)\.(ts|py)$/.test(target);
      if (existsSync(join(app, target))) {
        if (shared) continue;
        throw new Error(`${target} already exists. Is "${one}" added already?`);
      }
      const template = readFileSync(source, "utf8").replaceAll("\r\n", "\n");
      writes.set(target, fill(expand(target.endsWith(".py") ? template.replaceAll("__filter__", "__pyfilter__") : template)));
    }
  }

  const node = framework === "express";
  const entry = node ? "src/app.ts" : "app/main.py";
  const text = readFileSync(join(app, entry), "utf8").replaceAll("\r\n", "\n");
  writes.set(
    entry,
    node
      ? register(
          text,
          "Add your own routes here",
          `import { ${names.__camel__}Routes } from "./routes/${one}.routes.ts";`,
          `  app.use("/${many}", ${names.__camel__}Routes(repo));`,
        )
      : register(
          text,
          "Add your own routers here",
          `from app.routes.${one}_routes import ${one}_routes`,
          `    app.include_router(${one}_routes(repo), prefix="/${many}")`,
        ),
  );

  for (const [target, content] of writes) {
    mkdirSync(dirname(join(app, target)), { recursive: true });
    writeFileSync(join(app, target), content);
  }
  return [...writes.keys()].sort();
}
