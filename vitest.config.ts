import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "apps/api",
      "apps/mobile",
      "packages/*",
      { test: { name: "workspace", include: ["test/**/*.test.ts"] } },
    ],
  },
});
