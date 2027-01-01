// What the person chose, and what to tell them afterwards.
export type Answers = { name: string; framework: string; database: string; auth: string };

export const DEFAULTS: Answers = { name: "my-app", framework: "express", database: "postgres", auth: "email-password" };

/** npm, pnpm, yarn and bun each say who they are when they run a package. */
export function packageManager(userAgent = ""): string {
  const name = userAgent.split("/")[0];
  return ["pnpm", "yarn", "bun"].includes(name) ? name : "npm";
}

export function nextSteps(answers: Answers, language: string, manager: string): string[] {
  const passwords = answers.auth.includes("email-password");
  const run =
    language === "python"
      ? ["uv sync", "uv run python -m app"]
      : [`${manager} install`, manager === "npm" ? "npm start" : `${manager} run start`];
  return [
    `cd ${answers.name}`,
    "cp .env.example .env",
    `docker compose up -d db${passwords ? " mail" : ""}`,
    ...run,
  ];
}
