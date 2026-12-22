import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to a PostgreSQL database for end-to-end tests");
}

export const testUser = { email: "test@example.com", password: "correct horse battery" };
export const publishedServerUrl = "http://localhost:3101";
const developmentServerUrl = "http://localhost:3100";

const sharedEnv = {
  DATABASE_URL: databaseUrl,
  WEB_DIST_DIR: "apps/mobile/dist",
  BETTER_AUTH_SECRET: "a-secret-only-for-tests-with-32-characters",
  TMDB_API_KEY: "only.for.tests",
};

function server(url: string, env: Record<string, string>) {
  return {
    command: "node apps/api/src/main.ts",
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: `${url}/api/health`,
    reuseExistingServer: false,
    env: {
      ...sharedEnv,
      PUBLIC_URL: url,
      PORT: new URL(url).port,
      ...env,
    },
  };
}

export default defineConfig({
  testDir: "./tests",
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: developmentServerUrl,
    locale: "en-US",
    trace: "off",
  },
  webServer: [
    server(developmentServerUrl, { DEVELOPMENT_SIGN_IN_PASSWORD: testUser.password }),
    // Set up like the published server image.
    server(publishedServerUrl, { NODE_ENV: "production" }),
  ],
});
