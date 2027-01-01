import { addResource } from "../../core/generator/add-resource.ts";

export function resource(name: string, fields: string[]): void {
  const files = addResource({ app: process.cwd(), name, fields });
  console.log(`\nAdded ${name}:\n${files.map((file) => `  ${file}`).join("\n")}\n\nRestart the app to use it. Each user sees only their own.\n`);
}
