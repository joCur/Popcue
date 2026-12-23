import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const validSettings = {
  DATABASE_URL: "postgres://popcue@127.0.0.1:5432/popcue",
  PUBLIC_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a-secret-only-for-tests-with-32-characters",
  PRIVACY_CONTACT: "privacy@example.com",
  TMDB_API_KEY: "only.for.tests",
};

function startServer(settings: Record<string, string | undefined>) {
  return spawnSync(process.execPath, [join(import.meta.dirname, "../src/main.ts")], {
    encoding: "utf8",
    env: { ...validSettings, ...settings },
    timeout: 10_000,
  });
}

describe("starting the server", () => {
  it.each([
    { setting: "DATABASE_URL", problem: "missing", value: undefined },
    { setting: "DATABASE_URL", problem: "not a PostgreSQL address", value: "mysql://db/popcue" },
    { setting: "PUBLIC_URL", problem: "missing", value: undefined },
    { setting: "PUBLIC_URL", problem: "empty", value: "" },
    { setting: "PUBLIC_URL", problem: "an address without a protocol", value: "popcue.example" },
    { setting: "BETTER_AUTH_SECRET", problem: "missing", value: undefined },
    { setting: "BETTER_AUTH_SECRET", problem: "too short", value: "secret" },
    { setting: "PRIVACY_CONTACT", problem: "missing", value: undefined },
    { setting: "PRIVACY_CONTACT", problem: "empty", value: "" },
    { setting: "TMDB_API_KEY", problem: "missing", value: undefined },
    { setting: "TMDB_API_KEY", problem: "TMDB's shorter API key", value: "abc123" },
  ])("exits and names $setting when it is $problem", ({ setting, value }) => {
    const { status, stderr } = startServer({ [setting]: value });

    expect(status).toBe(1);
    expect(stderr).toContain(setting);
    for (const other of Object.keys(validSettings).filter((name) => name !== setting)) {
      expect(stderr).not.toContain(other);
    }
  });

  it("exits in production mode while the development sign-in is on, and names its setting", () => {
    const { status, stderr } = startServer({
      NODE_ENV: "production",
      DEVELOPMENT_SIGN_IN_PASSWORD: "correct horse battery",
    });

    expect(status).toBe(1);
    expect(stderr).toContain("DEVELOPMENT_SIGN_IN_PASSWORD");
  });
});
