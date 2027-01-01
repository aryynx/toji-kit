import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { DATABASES, FRAMEWORKS, generate } from "../packages/core/generator/generate.ts";

const root = mkdtempSync(join(tmpdir(), "tojikit-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("generate", () => {
  for (const framework of Object.keys(FRAMEWORKS)) {
    for (const database of DATABASES) {
      it(`builds ${framework} with ${database}`, () => {
        const out = generate({ framework, database, out: join(root, `${framework}-${database}`) });
        for (const file of [".env.example", ".gitignore", ".dockerignore", "Dockerfile", "docker-compose.yml"]) {
          expect(existsSync(join(out, file)), file).toBe(true);
        }
        const node = framework !== "fastapi";
        const manifest = readFileSync(join(out, node ? "package.json" : "pyproject.toml"), "utf8");
        expect(manifest).not.toContain("__NAME__");
        expect(manifest).not.toContain("__DEPENDENCIES__");
        expect(readFileSync(join(out, "Dockerfile"), "utf8")).not.toContain("__PORT__");
        const source = node ? "src" : "app";
        for (const folder of ["routes", "controllers", "services", "models", "repositories", "validators", "middleware", "utils"]) {
          expect(existsSync(join(out, source, folder)), folder).toBe(true);
        }
      });
    }
  }

  it("rejects unknown choices and never overwrites", () => {
    const out = join(root, "once");
    expect(() => generate({ framework: "rails", database: "postgres", out })).toThrow("Unknown framework");
    expect(() => generate({ framework: "express", database: "sqlite", out })).toThrow("Unknown database");
    generate({ framework: "express", database: "postgres", out });
    expect(() => generate({ framework: "express", database: "postgres", out })).toThrow("already exists");
  });
});
