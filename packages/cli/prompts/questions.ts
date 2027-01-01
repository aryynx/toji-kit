// Asks only for what was not given on the command line.
import { cancel, isCancel, select, text } from "@clack/prompts";
import { MANIFEST } from "../../core/generator/generate.ts";
import { type Answers, DEFAULTS } from "../configuration/project.ts";

function answered<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) {
    cancel("Nothing was created.");
    process.exit(1);
  }
  return value as Exclude<T, symbol>;
}

async function choose(message: string, options: Record<string, string>, hint?: string): Promise<string> {
  return answered(
    await select({
      message: hint ? `${message} (${hint})` : message,
      options: Object.entries(options).map(([value, label]) => ({ value, label })),
    }),
  );
}

export async function ask(given: Partial<Answers>): Promise<Answers> {
  const frameworks = Object.entries(MANIFEST.frameworks);
  const ready = Object.fromEntries(frameworks.filter(([, item]) => !item.comingSoon).map(([id, item]) => [id, item.label]));
  const soon = frameworks.filter(([, item]) => item.comingSoon).map(([, item]) => item.label);

  const name =
    given.name ??
    answered(await text({ message: "Project name", placeholder: DEFAULTS.name, defaultValue: DEFAULTS.name }));
  return {
    name,
    framework: given.framework ?? (await choose("Framework", ready, `${soon.join(" and ")} coming soon`)),
    database: given.database ?? (await choose("Database", MANIFEST.databases)),
    auth: given.auth ?? (await choose("Login", MANIFEST.auth)),
  };
}
