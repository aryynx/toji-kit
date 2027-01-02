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
import { addResource } from "./add-resource.ts";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));

// Choices and pinned versions. The Python generator reads the same file.
export const MANIFEST = JSON.parse(readFileSync(new URL("manifest.json", import.meta.url), "utf8")) as {
  version: string;
  frameworks: Record<
    string,
    {
      label: string;
      language: "node" | "python";
      port: number;
      databasePortOffset: number;
      comingSoon?: boolean;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    }
  >;
  databases: Record<string, string>;
  auth: Record<string, string>;
  authMethods: string[];
  types: Record<string, { label: string; comingSoon?: boolean; resources?: Record<string, string> }>;
  coreLayers: string[];
  nodeBase: { dependencies: Record<string, string>; devDependencies: Record<string, string> };
  crmGraphql: { dependencies: Record<string, string> };
  mail: { dependencies: Record<string, string>; devDependencies: Record<string, string> };
  emailPassword: { python: string[] };
  pythonBase: string[];
};

// To add a framework: add it to manifest.json and add its templates. Nothing else changes.
export const FRAMEWORKS = MANIFEST.frameworks;
export const DATABASES = Object.keys(MANIFEST.databases);
export const AUTH_METHODS = MANIFEST.authMethods;

/**
 * Keeps only what the chosen login methods need. "a|b" means either one. In a template:
 *   a first line "// #file google" drops the whole file without Google;
 *   "// #if google" ... "// #endif" drops a block, and a line ending "// #google" drops that line.
 * Python files use "# #" in the same way.
 */
export function select(text: string, chosen: readonly string[]): string | null {
  const wanted = (tag: string) => tag.split("|").some((method) => chosen.includes(method));
  const file = /^(?:\/\/|#) #file ([\w|-]+)\r?\n/.exec(text);
  if (file && !wanted(file[1])) return null;
  const kept: string[] = [];
  let skipping = false;
  for (const line of text.slice(file?.[0].length ?? 0).split("\n")) {
    const block = /^\s*(?:\/\/|#) #(if|endif)(?: ([\w|-]+))?\s*$/.exec(line);
    if (block) {
      skipping = block[1] === "if" && !wanted(block[2]);
      continue;
    }
    if (skipping) continue;
    const tag = /\s*(?:\/\/|#) #([\w|-]+)\r?$/.exec(line);
    if (!tag) kept.push(line);
    else if (wanted(tag[1])) kept.push(line.slice(0, tag.index));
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
      const text = readFileSync(path, "utf8");
      // Always written with Unix line endings, whatever the machine that published the templates.
      const selected = select(text.replaceAll("\r\n", "\n"), chosen);
      if (selected === null) rmSync(path);
      else if (selected !== text) writeFileSync(path, selected);
    }
  }
}

function edit(file: string, change: (text: string) => string) {
  writeFileSync(file, change(readFileSync(file, "utf8")));
}

export function generate(options: { framework: string; database: string; out: string; auth?: string; type?: string }): string {
  const { framework, database, type = "auth" } = options;
  const crmGraphql = type === "crm" && framework === "express" && database === "postgres";
  const auth = [...new Set((options.auth ?? "email-password").split(",").map((item) => item.trim()))];
  if (!auth.every((item) => AUTH_METHODS.includes(item))) {
    throw new Error(`Unknown login method in "${options.auth}". Choose: ${AUTH_METHODS.join(", ")}.`);
  }
  const passwords = auth.includes("email-password");
  const magic = auth.includes("magic-link");
  // Both of these send email.
  const mails = passwords || magic;
  if (!Object.hasOwn(FRAMEWORKS, framework)) {
    throw new Error(`Unknown framework "${framework}". Choose: ${Object.keys(FRAMEWORKS).join(", ")}.`);
  }
  if (!DATABASES.includes(database)) {
    throw new Error(`Unknown database "${database}". Choose: ${DATABASES.join(", ")}.`);
  }
  const kind = MANIFEST.types[type];
  if (!kind) throw new Error(`Unknown type "${type}". Choose: ${Object.keys(MANIFEST.types).join(", ")}.`);
  if (kind.comingSoon) throw new Error(`${kind.label} is coming soon. Choose auth or crm for now.`);
  const resources = Object.entries(kind.resources ?? {});
  const out = resolve(options.out);
  // Never overwrite: the folder may hold code someone has edited.
  if (existsSync(out)) throw new Error(`${out} already exists. Remove it or choose another name.`);

  const chosen = FRAMEWORKS[framework];
  if (magic && chosen.comingSoon) throw new Error(`Magic link login is not available for ${chosen.label} yet.`);
  if (resources.length > 0 && chosen.comingSoon) throw new Error(`${kind.label} is not available for ${chosen.label} yet.`);
  const { language, port, databasePortOffset } = chosen;
  const db = JSON.parse(readFileSync(join(PACKAGES, "databases", database, "database.json"), "utf8"));

  mkdirSync(out, { recursive: true });
  const templates = join(PACKAGES, "generators", framework, "templates");
  const layers = [...MANIFEST.coreLayers, ...(mails ? ["auth/email"] : []), ...auth.map((method) => `auth/${method}`)];
  for (const layer of layers) {
    // Node frameworks share everything that does not touch the web framework.
    const sources = language === "node" ? [join(PACKAGES, "generators", "node", "templates"), templates] : [templates];
    for (const source of sources) {
      if (existsSync(join(source, layer))) cpSync(join(source, layer), out, { recursive: true });
    }
  }
  cpSync(join(PACKAGES, "databases", database, db[language].folder), out, { recursive: true });
  if (crmGraphql) cpSync(join(templates, "crm-graphql"), out, { recursive: true });
  prune(out, crmGraphql ? [...auth, "crm-graphql"] : auth);
  renameSync(join(out, "gitignore"), join(out, ".gitignore"));
  renameSync(join(out, "dockerignore"), join(out, ".dockerignore"));

  const name = basename(out).toLowerCase().replace(/[^a-z0-9-]/g, "-");
  if (language === "node") {
    edit(join(out, "package.json"), (text) => {
      const manifest = JSON.parse(text.replace("__NAME__", name));
      manifest.dependencies = {
        ...MANIFEST.nodeBase.dependencies,
        ...(mails ? MANIFEST.mail.dependencies : {}),
        ...chosen.dependencies,
        ...db.node.dependencies,
        ...(crmGraphql ? MANIFEST.crmGraphql.dependencies : {}),
      };
      manifest.devDependencies = {
        ...MANIFEST.nodeBase.devDependencies,
        ...(mails ? MANIFEST.mail.devDependencies : {}),
        ...chosen.devDependencies,
        ...db.node.devDependencies,
      };
      return `${JSON.stringify(manifest, null, 2)}\n`;
    });
    for (const file of ["Dockerfile", "src/config/env.ts"]) {
      edit(join(out, file), (content) => content.replaceAll("__PORT__", String(port)));
    }
  } else {
    const dependencies = [...MANIFEST.pythonBase, ...(passwords ? MANIFEST.emailPassword.python : []), ...db.python.dependencies].map((item) => `\n  "${item}",`).join("");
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
      ...(mails
        ? [
            "# Local test mailbox (http://127.0.0.1:8025). For real email use your provider's SMTP address.",
            "SMTP_URL=smtp://127.0.0.1:1025",
            "MAIL_FROM=no-reply@example.test",
            "# Inside Docker the app uses the test mailbox. For real email there, set this one:",
            "# DOCKER_SMTP_URL=",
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
      "# Your website: links in emails open it, and Google sign-in returns to it",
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
      ...(mails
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
      // Taken from .env, never written into this file.
      "      APP_URL: ${APP_URL:-http://localhost:3000}",
      ...(mails
        ? ["      SMTP_URL: ${DOCKER_SMTP_URL:-smtp://mail:1025}", "      MAIL_FROM: ${MAIL_FROM:-no-reply@example.test}"]
        : []),
      ...(auth.includes("google")
        ? ["      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}", "      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}", `      PUBLIC_URL: \${PUBLIC_URL:-http://localhost:${port}}`]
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
  const usage = crmGraphql ? `\n${readFileSync(join(out, "README.md"), "utf8")}` : "";
  writeFileSync(
    join(out, "README.md"),
    `# ${name}\n\n${resources.length > 0 ? `${kind.label} with login by` : "Login with"} ${auth.join(" and ")}, using ${framework} and ${database}.\n\n\`\`\`sh\ncp .env.example .env\ndocker compose up -d db${mails ? " mail" : ""}\n${run}\n\`\`\`\n\nOr run everything in Docker: \`docker compose up --build\`.\n\n${guide}${usage}`,
  );
  // The app type's records, each written the same way "tojikit add resource" writes one.
  for (const [resource, fields] of resources) addResource({ app: out, name: resource, fields: fields.split(" ") });
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      framework: { type: "string" },
      database: { type: "string" },
      auth: { type: "string" },
      type: { type: "string" },
      out: { type: "string" },
    },
  });
  const { framework = "express", database = "postgres" } = values;
  try {
    const out = generate({
      framework,
      database,
      auth: values.auth,
      type: values.type,
      out: values.out ?? join(".generated", `${framework}-${database}`),
    });
    console.log(`Created ${out}`);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
