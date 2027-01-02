import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { addResource } from "../packages/core/generator/add-resource.ts";
import { DATABASES, generate, MANIFEST } from "../packages/core/generator/generate.ts";

const root = mkdtempSync(join(tmpdir(), "tojikit-resource-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const FIELDS = ["title:string", "body:text", "views:number", "done:boolean", "order"];
function checkGraphql(app: string, framework: string, enabled: boolean) {
  const entry = readFileSync(join(app, framework === "express" ? "src/app.ts" : "app/main.py"), "utf8");
  const readme = readFileSync(join(app, "README.md"), "utf8");
  expect(existsSync(join(app, "src/routes/graphql.routes.ts"))).toBe(enabled);
  expect(entry.includes("./routes/graphql.routes.ts")).toBe(enabled);
  expect(entry.includes('app.use("/graphql", graphqlRoutes(repo))')).toBe(enabled);
  expect(readme.includes("/graphql")).toBe(enabled);
  if (enabled) {
    expect(entry.indexOf('app.use("/graphql"')).toBeLessThan(entry.indexOf("app.use(notFound"));
    expect(readme).toContain("x-csrf-protection: 1");
  }
  if (framework === "express") {
    const { dependencies } = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
    expect(dependencies.graphql).toBe(enabled ? MANIFEST.crmGraphql.dependencies.graphql : undefined);
  } else {
    expect(readFileSync(join(app, "pyproject.toml"), "utf8")).not.toMatch(/graphql/i);
  }
}
const python = (app: string, name: string) =>
  execFileSync("uv", ["run", "--quiet", "--no-project", "--with", "questionary==2.1.1", "python", "-m", "tojikit", "add", "resource", name, ...FIELDS], {
    cwd: app,
    env: { ...process.env, PYTHONPATH: join(import.meta.dirname, "../packages/cli-python"), PYTHONDONTWRITEBYTECODE: "1" },
    stdio: "pipe",
  });

describe("add resource", () => {
  for (const framework of ["express", "fastapi"]) {
    for (const database of DATABASES) {
      it(`writes the same files from npm and pip for ${framework} with ${database}`, { timeout: 120_000 }, () => {
        const [byNode, byPython] = ["node", "python"].map((by) =>
          generate({ framework, database, out: join(root, `${by}-${framework}-${database}`) }),
        );
        const files: string[] = [];
        checkGraphql(byNode, framework, false);
        for (const name of ["note", "blog_category"]) {
          files.push(...addResource({ app: byNode, name, fields: FIELDS }));
          python(byPython, name);
        }
        for (const file of new Set(files)) {
          const text = readFileSync(join(byNode, file), "utf8");
          expect(readFileSync(join(byPython, file), "utf8"), file).toBe(text);
          expect(text, file).not.toMatch(/@each|__(one|many|One|Many|MANY|camel|field|sql|zod|ts|py|column|tsSample|pySample)__/);
        }
        const entry = readFileSync(join(byNode, framework === "express" ? "src/app.ts" : "app/main.py"), "utf8");
        expect(entry).toContain("/blog_categories");
      });
    }
  }

  it("refuses what would break the app, and leaves it untouched", () => {
    const app = generate({ framework: "express", database: "postgres", out: join(root, "refuse") });
    const before = readFileSync(join(app, "src/app.ts"), "utf8");
    for (const [name, fields] of [
      ["user", ["title"]],
      ["Bad-Name", ["title"]],
      ["note", []],
      ["note", ["id:string"]],
      ["note", ["title:date"]],
      ["note", ['x"; DROP TABLE users;--']],
      ["note", ["a", "a"]],
    ] as const) {
      expect(() => addResource({ app, name, fields: [...fields] }), `${name} ${fields}`).toThrow();
    }
    expect(readFileSync(join(app, "src/app.ts"), "utf8")).toBe(before);
    addResource({ app, name: "note", fields: ["title"] });
    expect(() => addResource({ app, name: "note", fields: ["title"] })).toThrow(/already exists/);
    expect(() => addResource({ app: root, name: "task", fields: ["title"] })).toThrow(/inside/);
  });
});

it("gives the Docker app the settings from .env", () => {
  const app = generate({ framework: "express", database: "postgres", auth: "email-password,google", out: join(root, "compose") });
  const compose = readFileSync(join(app, "docker-compose.yml"), "utf8");
  for (const name of ["APP_URL", "MAIL_FROM", "DOCKER_SMTP_URL", "PUBLIC_URL"]) expect(compose).toContain(`\${${name}:-`);
});

describe("the CRM app type", () => {
  for (const framework of ["express", "fastapi"]) {
    for (const database of DATABASES) {
      it(`is the same from npm and pip for ${framework} with ${database}`, { timeout: 120_000 }, () => {
        const name = `crm-${framework}-${database}`;
        const byNode = generate({ framework, database, type: "crm", out: join(root, "node", name) });
        const byPython = join(root, "py", name);
        execFileSync(
          "uv",
          ["run", "--quiet", "--no-project", "--with", "questionary==2.1.1", "python", "-m", "tojikit", byPython,
            "--type", "crm", "--framework", framework, "--database", database, "--yes"],
          { env: { ...process.env, PYTHONPATH: join(import.meta.dirname, "../packages/cli-python"), PYTHONDONTWRITEBYTECODE: "1" }, stdio: "pipe" },
        );
        const listFiles = (app: string) => readdirSync(app, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => relative(app, join(entry.parentPath, entry.name))).sort();
        const files = listFiles(byNode);
        expect(listFiles(byPython)).toEqual(files);
        checkGraphql(byNode, framework, framework === "express" && database === "postgres");
        expect(files.length).toBeGreaterThan(40);
        for (const file of files) {
          const text = readFileSync(join(byNode, file), "utf8");
          expect(readFileSync(join(byPython, file), "utf8"), file).toBe(text);
          expect(text, file).not.toMatch(/^\s*@(if|end|each|ref|choice|filter|optional|target)\b/m);
        }
      });
    }
  }

  it("refuses a link to a record that is not there, and types that are not ready", () => {
    const app = generate({ framework: "express", database: "postgres", out: join(root, "no-target") });
    expect(() => addResource({ app, name: "contact", fields: ["company_id:ref:company"] })).toThrow(/first/);
    expect(() => addResource({ app, name: "deal", fields: ["stage:choice:a,a"] })).toThrow();
    expect(() => generate({ framework: "express", database: "postgres", type: "ecommerce", out: join(root, "shop") })).toThrow(/coming soon/);
    expect(() => generate({ framework: "fastify", database: "postgres", type: "crm", out: join(root, "fast") })).toThrow(/not available|coming soon/);
  });
});
