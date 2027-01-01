// Node will not run TypeScript from inside node_modules, so compile before publishing, and
// copy the templates next to the compiled generator, in the same layout as in the repository.
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const packages = join(here, "..");
const dist = join(here, "dist");
const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc");

rmSync(dist, { recursive: true, force: true });
execFileSync(
  process.execPath,
  [
    tsc,
    join(here, "index.ts"),
    ...["--ignoreConfig", "--rootDir", packages, "--outDir", dist, "--module", "nodenext", "--target", "es2023"],
    ...["--types", "node", "--skipLibCheck", "--strict", "--rewriteRelativeImportExtensions"],
  ],
  { stdio: "inherit", cwd: join(packages, "..") },
);
chmodSync(join(dist, "cli", "index.js"), 0o755);

// Never ship anything installed or cached while trying the templates.
const skip = new Set(["node_modules", "__pycache__", ".venv", ".pytest_cache", ".env"]);
for (const folder of ["generators", "databases", "resources"]) {
  cpSync(join(packages, folder), join(dist, folder), { recursive: true, filter: (path) => !skip.has(basename(path)) });
}
cpSync(join(packages, "core", "generator", "manifest.json"), join(dist, "core", "generator", "manifest.json"));
for (const file of ["README.md", "LICENSE"]) cpSync(join(packages, "..", file), join(here, file));
