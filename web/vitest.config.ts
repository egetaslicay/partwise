import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // the real package throws outside a React server bundle
      "server-only": path.resolve(__dirname, "test/stubs/empty.ts"),
    },
  },
  test: {
    globalSetup: ["./test/global-setup.ts"],
    // DB tests share one database, so run files one at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://partwise:partwise@localhost:5432/partwise_test",
    },
  },
});
