import { defineConfig } from "vitest/config";

// Only the generator tests. Template tests run inside a generated app.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
