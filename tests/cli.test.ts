import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { nextSteps, packageManager } from "../packages/cli/configuration/project.ts";
import { DATABASES, FRAMEWORKS, generate, MANIFEST } from "../packages/core/generator/generate.ts";

const root = mkdtempSync(join(tmpdir(), "tojikit-cli-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const repository = fileURLToPath(new URL("..", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";

/** Every file in a folder with its exact contents. */
function snapshot(folder: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(folder, path).replaceAll("\\", "/")] = readFileSync(path, "utf8");
  }
  return files;
}

// Every way of combining the login methods.
const AUTH_CHOICES = MANIFEST.authMethods.reduce<string[]>((all, method) => [...all, method, ...all.map((some) => `${some},${method}`)], []);

describe("the Python generator", () => {
  it("makes exactly the same files as the TypeScript one, for every choice", { timeout: 300_000 }, () => {
    const choices = Object.keys(FRAMEWORKS).flatMap((framework) =>
      DATABASES.flatMap((database) =>
        AUTH_CHOICES.filter((auth) => !FRAMEWORKS[framework].comingSoon || !auth.includes("magic-link")).map((auth) => ({
          framework,
          database,
          auth,
        })),
      ),
    );
    const cases = choices.map((choice, index) => ({ ...choice, node: join(root, "node", `${index}`, "app"), py: join(root, "py", `${index}`, "app") }));
    for (const item of cases) generate({ ...item, out: item.node });
    // One Python process for all of them.
    execFileSync(
      python,
      [
        "-c",
        "import json, sys\nfrom tojikit.generate import generate\nfor c in json.load(sys.stdin): generate(c['framework'], c['database'], c['py'], c['auth'])",
      ],
      { input: JSON.stringify(cases), env: { ...process.env, PYTHONPATH: join(repository, "packages", "cli-python"), PYTHONDONTWRITEBYTECODE: "1" } },
    );
    for (const item of cases) {
      expect(snapshot(item.py), `${item.framework} ${item.database} ${item.auth}`).toEqual(snapshot(item.node));
    }
  });
});

describe("the CLI", () => {
  it("names the package manager that ran it", () => {
    expect(packageManager("pnpm/10.0.0 npm/? node/v24")).toBe("pnpm");
    expect(packageManager("bun/1.3.0")).toBe("bun");
    expect(packageManager(undefined)).toBe("npm");
  });

  it("tells the person how to start what they made", () => {
    const answers = { name: "shop", type: "auth", framework: "express", database: "postgres", auth: "google" };
    expect(nextSteps(answers, "node", "yarn")).toEqual([
      "cd shop",
      "cp .env.example .env",
      "docker compose up -d db",
      "yarn install",
      "yarn run start",
    ]);
  });
});
