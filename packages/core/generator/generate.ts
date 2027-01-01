// Builds a standalone app by layering template folders: framework pieces, then the database.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));

// To add a framework: add it here and add its templates. Nothing else changes.
export const FRAMEWORKS = {
  express: {
    language: "node",
    port: 4000,
    databasePortOffset: 0,
    dependencies: { express: "5.3.0" },
    devDependencies: { "@types/express": "5.0.6" },
  },
  fastapi: { language: "python", port: 8000, databasePortOffset: 1, dependencies: {}, devDependencies: {} },
  fastify: {
    language: "node",
    port: 4100,
    databasePortOffset: 2,
    dependencies: { fastify: "5.12.10" },
    devDependencies: {},
  },
  elysia: {
    language: "node",
    port: 4200,
    databasePortOffset: 3,
    dependencies: { elysia: "1.4.34", "@elysiajs/node": "1.4.5" },
    devDependencies: {},
  },
} as const;
export const DATABASES = ["postgres", "mongodb"] as const;

type Framework = keyof typeof FRAMEWORKS;
type Database = (typeof DATABASES)[number];

export const AUTH_METHODS = ["email-password", "google"] as const;
const CORE_LAYERS = ["base", "security", "sessions/cookie"];

/**
 * Keeps only what the chosen login methods need. In a template:
 *   a first line "// #file google" drops the whole file without Google;
 *   "// #if google" ... "// #endif" drops a block, and a line ending "// #google" drops that line.
 * Python files use "# #" in the same way.
 */
export function select(text: string, chosen: readonly string[]): string | null {
  const file = /^(?:\/\/|#) #file ([\w-]+)\r?\n/.exec(text);
  if (file && !chosen.includes(file[1])) return null;
  const kept: string[] = [];
  let skipping = false;
  for (const line of text.slice(file?.[0].length ?? 0).split("\n")) {
    const block = /^\s*(?:\/\/|#) #(if|endif)(?: ([\w-]+))?\s*$/.exec(line);
    if (block) {
      skipping = block[1] === "if" && !chosen.includes(block[2]);
      continue;
    }
    if (skipping) continue;
    const tag = /\s*(?:\/\/|#) #([\w-]+)\r?$/.exec(line);
    if (!tag) kept.push(line);
    else if (chosen.includes(tag[1])) kept.push(line.slice(0, tag.index));
  }
  // Dropped lines must not leave wider gaps than the language normally has.
  const joined = kept.join("\n");
  return joined.replace(/\n{4,}/g, "\n\n\n");
}

function prune(folder: string, chosen: readonly string[]) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      prune(path, chosen);
      if (readdirSync(path).length === 0) rmdirSync(path);
    } else {
      const text = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
      const selected = select(text, chosen);
      if (selected === null) rmSync(path);
      else if (selected !== text) writeFileSync(path, selected);
    }
  }
}

const NODE_BASE = {
  dependencies: {},
  devDependencies: { "@types/node": "26.6.12", typescript: "7.1.2" },
};
// Added only when the app has email and password login.
const EMAIL_PASSWORD = {
  dependencies: { zod: "4.6.7", nodemailer: "11.4.1" },
  devDependencies: { "@types/nodemailer": "8.0.2" },
  python: ["argon2-cffi==25.1.0"],
};
const PYTHON_BASE = [
  "fastapi==0.170.9",
  "uvicorn==0.58.0",
  "pydantic==2.14.4",
  "python-dotenv==1.2.5",
];

function edit(file: string, change: (text: string) => string) {
  writeFileSync(file, change(readFileSync(file, "utf8")));
}

export function generate(options: { framework: string; database: string; out: string; auth?: string }): string {
  const { framework, database } = options;
  const auth = [...new Set((options.auth ?? "email-password").split(",").map((item) => item.trim()))];
  if (!auth.every((item) => (AUTH_METHODS as readonly string[]).includes(item))) {
    throw new Error(`Unknown login method in "${options.auth}". Choose: ${AUTH_METHODS.join(", ")}.`);
  }
  const passwords = auth.includes("email-password");
  if (!Object.hasOwn(FRAMEWORKS, framework)) {
    throw new Error(`Unknown framework "${framework}". Choose: ${Object.keys(FRAMEWORKS).join(", ")}.`);
  }
  if (!DATABASES.includes(database as Database)) {
    throw new Error(`Unknown database "${database}". Choose: ${DATABASES.join(", ")}.`);
  }
  const out = resolve(options.out);
  // Never overwrite: the folder may hold code someone has edited.
  if (existsSync(out)) throw new Error(`${out} already exists. Remove it or choose another --out.`);

  const chosen = FRAMEWORKS[framework as Framework];
  const { language, port, databasePortOffset } = chosen;
  const db = JSON.parse(readFileSync(join(PACKAGES, "databases", database, "database.json"), "utf8"));

  mkdirSync(out, { recursive: true });
  const templates = join(PACKAGES, "generators", framework, "templates");
  for (const layer of [...CORE_LAYERS, ...auth.map((method) => `auth/${method}`)]) {
    // Node frameworks share everything that does not touch the web framework.
    const sources = language === "node" ? [join(PACKAGES, "generators", "node", "templates"), templates] : [templates];
    for (const source of sources) {
      if (existsSync(join(source, layer))) cpSync(join(source, layer), out, { recursive: true });
    }
  }
  cpSync(join(PACKAGES, "databases", database, db[language].folder), out, { recursive: true });
  prune(out, auth);
  renameSync(join(out, "gitignore"), join(out, ".gitignore"));
  renameSync(join(out, "dockerignore"), join(out, ".dockerignore"));

  const name = basename(out).toLowerCase().replace(/[^a-z0-9-]/g, "-");
  if (language === "node") {
    edit(join(out, "package.json"), (text) => {
      const manifest = JSON.parse(text.replace("__NAME__", name));
      manifest.dependencies = {
        ...NODE_BASE.dependencies,
        ...(passwords ? EMAIL_PASSWORD.dependencies : {}),
        ...chosen.dependencies,
        ...db.node.dependencies,
      };
      manifest.devDependencies = {
        ...NODE_BASE.devDependencies,
        ...(passwords ? EMAIL_PASSWORD.devDependencies : {}),
        ...chosen.devDependencies,
        ...db.node.devDependencies,
      };
      return `${JSON.stringify(manifest, null, 2)}\n`;
    });
    for (const file of ["Dockerfile", "src/config/env.ts"]) {
      edit(join(out, file), (content) => content.replaceAll("__PORT__", String(port)));
    }
  } else {
    const dependencies = [...PYTHON_BASE, ...(passwords ? EMAIL_PASSWORD.python : []), ...db.python.dependencies].map((item) => `\n  "${item}",`).join("");
    edit(join(out, "pyproject.toml"), (text) =>
      text.replace("__NAME__", name).replace("__DEPENDENCIES__", `${dependencies}\n`),
    );
  }

  const databasePort = db.port + databasePortOffset;
  const url = (host: string, at: number) => db.url.replace("HOST", host).replace("PORT", String(at));
  writeFileSync(
    join(out, ".env.example"),
    [
      "# Local Docker database. For Neon, MongoDB Atlas or your own server, change DATABASE_URL only.",
      `DATABASE_URL=${url("127.0.0.1", databasePort)}`,
      `PORT=${port}`,
      ...(passwords
        ? [
            "# Local test mailbox (http://127.0.0.1:8025). For real email use your provider's SMTP address.",
            "SMTP_URL=smtp://127.0.0.1:1025",
            "MAIL_FROM=no-reply@example.test",
          ]
        : []),
      ...(auth.includes("google")
        ? [
            "# Google Cloud console > Credentials > OAuth client ID (Web application). Add this redirect URI:",
            `#   http://localhost:${port}/auth/google/callback`,
            "GOOGLE_CLIENT_ID=",
            "GOOGLE_CLIENT_SECRET=",
            "# This app's own public address. Set it once deployed.",
            "# PUBLIC_URL=https://api.example.com",
          ]
        : []),
      "# Your website: reset links open it, and Google sign-in returns to it",
      "APP_URL=http://localhost:3000",
      "HOST=127.0.0.1",
      "# production turns on the Secure cookie flag (needs HTTPS)",
      "APP_ENV=development",
      "",
    ].join("\n"),
  );

  writeFileSync(
    join(out, "docker-compose.yml"),
    [
      "# Development setup. Change the database password before using this anywhere else.",
      "services:",
      "  db:",
      ...db.compose.map((line: string) => `    ${line}`),
      "    ports:",
      `      - "127.0.0.1:${databasePort}:${db.port}"`,
      "    restart: unless-stopped",
      ...(passwords
        ? [
            "  mail:",
            "    image: axllent/mailpit:latest",
            "    ports:",
            '      - "127.0.0.1:1025:1025"',
            '      - "127.0.0.1:8025:8025"',
            "    restart: unless-stopped",
          ]
        : []),
      "  app:",
      "    build: .",
      "    environment:",
      `      DATABASE_URL: ${url("db", db.port)}`,
      "      APP_ENV: development",
      ...(passwords ? ["      SMTP_URL: smtp://mail:1025"] : []),
      // Taken from .env, never written into this file.
      ...(auth.includes("google")
        ? ["      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}", "      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}"]
        : []),
      "    ports:",
      `      - "127.0.0.1:${port}:${port}"`,
      "    depends_on:",
      "      db:",
      "        condition: service_healthy",
      "    restart: unless-stopped",
      "volumes:",
      "  data:",
      "",
    ].join("\n"),
  );

  // How the app is started without Docker.
  const run = language === "node" ? "npm install\nnpm start" : "uv sync\nuv run python -m app";
  const root = language === "node" ? "src" : "app";
  const guide = [
    "## Where to write your code",
    "",
    `Everything is in \`${root}/\`. To add a feature, work down this list.`,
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
    `Register a new route file in \`${language === "node" ? "src/app.ts" : "app/main.py"}\`.`,
    "",
  ].join("\n");
  writeFileSync(
    join(out, "README.md"),
    `# ${name}\n\nLogin with ${auth.join(" and ")}, using ${framework} and ${database}.\n\n\`\`\`sh\ncp .env.example .env\ndocker compose up -d db${passwords ? " mail" : ""}\n${run}\n\`\`\`\n\nOr run everything in Docker: \`docker compose up --build\`.\n\n${guide}`,
  );
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      framework: { type: "string" },
      database: { type: "string" },
      auth: { type: "string" },
      out: { type: "string" },
    },
  });
  const { framework = "express", database = "postgres" } = values;
  try {
    const out = generate({
      framework,
      database,
      auth: values.auth,
      out: values.out ?? join(".generated", `${framework}-${database}`),
    });
    console.log(`Created ${out}`);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
