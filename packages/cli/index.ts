#!/usr/bin/env node
import { Command } from "commander";
import { MANIFEST } from "../core/generator/generate.ts";
import { bots } from "./commands/bots.ts";
import { create } from "./commands/create.ts";
import { resource } from "./commands/resource.ts";

const program = new Command("tojikit")
  .description("Create a backend you own, with login built in.")
  .version(MANIFEST.version)
  .argument("[name]", "folder to create")
  .option("--type <name>", "auth or crm (more coming soon)")
  .option("--framework <name>", "express or fastapi")
  .option("--database <name>", Object.keys(MANIFEST.databases).join(" or "))
  .option("--auth <methods>", "any of email-password, google, magic-link, separated by commas")
  .option("-y, --yes", "ask nothing and use the defaults")
  .action(async (name: string | undefined, options) => {
    const { yes, ...given } = options;
    await create({ ...given, ...(name ? { name } : {}) }, Boolean(yes));
  });

program
  .command("add")
  .description("add to an app you made")
  .command("resource <name> <fields...>")
  .description("routes, database code and tests for one kind of record, for example: note title:string done:boolean")
  .action(resource);

program
  .command("bots")
  .description("send simulated users through a running app")
  .requiredOption("--url <address>", "the running app, for example http://localhost:4000")
  .option("--users <n>", "how many users", Number, 10)
  .option("--visits <n>", "how often each user comes back and logs in", Number, 2)
  .option("--concurrency <n>", "how many at once", Number, 5)
  .option("--think <ms>", "longest pause before a step", Number, 0)
  .option("--seed <text>", "repeat a run")
  .option("--report <file>", "where to save the JSON report", "tojikit-report.json")
  .option("--allow-remote", "test an address that is not this computer")
  .action(bots);

try {
  await program.parseAsync();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
