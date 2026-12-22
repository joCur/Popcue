import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const validSettings = {
  DATABASE_URL: "postgres://popcue@127.0.0.1:5432/popcue",
  PUBLIC_URL: "http://localhost:3000",
};

describe("starting the server", () => {
  it.each([
    { setting: "DATABASE_URL", problem: "missing", value: undefined },
    { setting: "DATABASE_URL", problem: "not a PostgreSQL address", value: "mysql://db/popcue" },
    { setting: "PUBLIC_URL", problem: "missing", value: undefined },
    { setting: "PUBLIC_URL", problem: "empty", value: "" },
    { setting: "PUBLIC_URL", problem: "an address without a protocol", value: "popcue.example" },
  ])("exits and names $setting when it is $problem", ({ setting, value }) => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "../src/main.ts")],
      { encoding: "utf8", env: { ...validSettings, [setting]: value }, timeout: 10_000 },
    );

    expect(status).toBe(1);
    expect(stderr).toContain(setting);
    for (const other of Object.keys(validSettings).filter((name) => name !== setting)) {
      expect(stderr).not.toContain(other);
    }
  });
});
