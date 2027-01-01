import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { addResource } from "../packages/core/generator/add-resource.ts";
import { DATABASES, generate } from "../packages/core/generator/generate.ts";

const root = mkdtempSync(join(tmpdir(), "tojikit-resource-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const FIELDS = ["title:string", "body:text", "views:number", "done:boolean", "order"];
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
