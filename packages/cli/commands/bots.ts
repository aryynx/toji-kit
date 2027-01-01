import { writeFileSync } from "node:fs";
import { describe, type Options, runBots } from "../../testing/bot-users/bots.ts";

export async function bots(options: Options & { report: string }): Promise<void> {
  const { seed, report } = await runBots(options);
  writeFileSync(options.report, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${describe(report, seed)}\nFull report: ${options.report}`);
  if (report.journeys.failed) process.exitCode = 1;
}
