#!/usr/bin/env node
import { Command } from "commander";
import { MANIFEST } from "../core/generator/generate.ts";
import { create } from "./commands/create.ts";

const program = new Command("tojikit")
  .description("Create a backend you own, with login built in.")
  .version(MANIFEST.version)
  .argument("[name]", "folder to create")
  .option("--framework <name>", "express or fastapi")
  .option("--database <name>", Object.keys(MANIFEST.databases).join(" or "))
  .option("--auth <methods>", "email-password, google or email-password,google")
  .option("-y, --yes", "ask nothing and use the defaults")
  .action(async (name: string | undefined, options) => {
    const { yes, ...given } = options;
    await create({ ...given, ...(name ? { name } : {}) }, Boolean(yes));
  });

try {
  await program.parseAsync();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
