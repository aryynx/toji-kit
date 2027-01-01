// Asks only for what was not given on the command line.
import { cancel, isCancel, multiselect, select, text } from "@clack/prompts";
import { MANIFEST } from "../../core/generator/generate.ts";
import { type Answers, DEFAULTS } from "../configuration/project.ts";

function answered<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) {
    cancel("Nothing was created.");
    process.exit(1);
  }
  return value as Exclude<T, symbol>;
}

async function choose(message: string, options: Record<string, string>): Promise<string> {
  return answered(
    await select({
      message,
      options: Object.entries(options).map(([value, label]) => ({ value, label })),
    }),
  );
}

/** Everything that is planned is listed; what is not built yet cannot be picked. */
const listed = (items: Record<string, { label: string; comingSoon?: boolean }>) =>
  Object.entries(items).map(([value, item]) => ({
    value,
    label: item.label,
    disabled: Boolean(item.comingSoon),
    hint: item.comingSoon ? "coming soon" : undefined,
  }));

export async function ask(given: Partial<Answers>): Promise<Answers> {
  const name =
    given.name ??
    answered(await text({ message: "Project name", placeholder: DEFAULTS.name, defaultValue: DEFAULTS.name }));
  const type =
    given.type ?? answered(await select({ message: "What are you building?", options: listed(MANIFEST.types) }));
  return {
    name,
    type,
    framework:
      given.framework ?? answered(await select({ message: "Framework", options: listed(MANIFEST.frameworks) })),
    database: given.database ?? (await choose("Database", MANIFEST.databases)),
    auth:
      given.auth ??
      answered(
        await multiselect({
          message: "Login methods (Space to pick, Enter to confirm)",
          options: Object.entries(MANIFEST.auth).map(([value, label]) => ({ value, label })),
          // So Enter alone gives the usual choice.
          initialValues: [DEFAULTS.auth],
          required: true,
        }),
      ).join(","),
  };
}
