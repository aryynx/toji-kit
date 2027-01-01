// What the person chose, and what to tell them afterwards.
export type Answers = { name: string; type: string; framework: string; database: string; auth: string };

export const DEFAULTS: Answers = {
  name: "my-app",
  type: "auth",
  framework: "express",
  database: "postgres",
  auth: "email-password",
};

/** npm, pnpm, yarn and bun each say who they are when they run a package. */
export function packageManager(userAgent = ""): string {
  const name = userAgent.split("/")[0];
  return ["pnpm", "yarn", "bun"].includes(name) ? name : "npm";
}

export function nextSteps(answers: Answers, language: string, manager: string): string[] {
  const mails = /email-password|magic-link/.test(answers.auth);
  const run =
    language === "python"
      ? ["uv sync", "uv run python -m app"]
      : [`${manager} install`, manager === "npm" ? "npm start" : `${manager} run start`];
  return [
    `cd ${answers.name}`,
    "cp .env.example .env",
    `docker compose up -d db${mails ? " mail" : ""}`,
    ...run,
  ];
}
