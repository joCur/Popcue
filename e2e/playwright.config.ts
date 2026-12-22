import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to a PostgreSQL database for end-to-end tests");
}

const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    locale: "en-US",
    trace: "off",
  },
  webServer: {
    command: "node apps/api/src/main.ts",
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: databaseUrl,
      PUBLIC_URL: baseURL,
      PORT: "3100",
      WEB_DIST_DIR: "apps/mobile/dist",
    },
  },
});
