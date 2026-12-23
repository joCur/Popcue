import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { tmdbToken } from "@popcue/movies/fixtures";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL must point to a PostgreSQL database for end-to-end tests");
}

export const databaseUrl = url;

export const testUser = { email: "test@example.com", password: "correct horse battery" };
export const publishedServerUrl = "http://localhost:3101";
export const filmCardsUrl = "http://localhost:3102";
const developmentServerUrl = "http://localhost:3100";

const filmCardsDir = "e2e/dist/film-cards";

const sharedEnv = {
  DATABASE_URL: databaseUrl,
  WEB_DIST_DIR: "apps/mobile/dist",
  BETTER_AUTH_SECRET: "a-secret-only-for-tests-with-32-characters",
  PRIVACY_CONTACT: "privacy@example.com",
  TMDB_API_KEY: tmdbToken,
};

function server(url: string, env: Record<string, string>) {
  return {
    command: "node --import ./e2e/tmdb-stand-in.ts apps/api/src/main.ts",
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

// A page with film cards only, which shows the films in its address.
const filmCardsServer = server(filmCardsUrl, {
  ROUTER_ROOT: "test/film-cards",
  WEB_DIST_DIR: filmCardsDir,
});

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
    {
      ...filmCardsServer,
      command: `pnpm --filter @popcue/mobile exec expo export --platform web --output-dir ../../${filmCardsDir} && ${filmCardsServer.command}`,
      timeout: 180_000,
    },
  ],
});
