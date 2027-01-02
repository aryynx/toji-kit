import { relative, resolve } from "node:path";
import { generate, MANIFEST } from "../../core/generator/generate.ts";
import { type Answers, DEFAULTS, nextSteps, packageManager } from "../configuration/project.ts";
import { ask } from "../prompts/questions.ts";

export async function create(given: Partial<Answers>, yes: boolean): Promise<void> {
  // Without a terminal to ask in, use the defaults.
  const answers = yes || !process.stdin.isTTY ? { ...DEFAULTS, ...given } : await ask(given);
  const type = MANIFEST.types[answers.type];
  if (!type) throw new Error(`Unknown type "${answers.type}". Choose: ${Object.keys(MANIFEST.types).join(", ")}.`);
  if (type.comingSoon) throw new Error(`${type.label} is coming soon. Choose auth or crm for now.`);
  const framework = MANIFEST.frameworks[answers.framework];
  if (framework?.comingSoon) throw new Error(`${framework.label} is coming soon. Choose express or fastapi for now.`);

  const out = generate({ ...answers, out: resolve(answers.name) });
  const steps = nextSteps(
    { ...answers, name: relative(process.cwd(), out) || "." },
    framework.language,
    packageManager(process.env.npm_config_user_agent),
  );
  console.log(`\nCreated ${out}\n\nNext:\n${steps.map((step) => `  ${step}`).join("\n")}\n`);
  if (framework.language === "node") console.log("The app needs Node.js 24.7 or newer.\n");
  if (answers.auth.includes("google")) {
    console.log("Before starting, put your Google client ID and secret in .env (see the comments there).\n");
  }
}
