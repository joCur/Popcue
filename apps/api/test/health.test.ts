import { once } from "node:events";
import { type AddressInfo, createServer } from "node:net";
import { createDatabase } from "@popcue/db";
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import rootManifest from "../../../package.json" with { type: "json" };
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

describe("GET /api/health", () => {
  it("succeeds with the released version and the time of the server's clock while the database is reachable", async () => {
    let now = new Date("2026-03-28T23:30:00Z");
    const app = createTestApp({ db: database.db, now: () => now });

    const first = await app.request("/api/health");
    now = new Date("2026-03-29T01:30:00Z");
    const second = await app.request("/api/health");

    expect(first.status).toBe(200);
    const { version } = rootManifest;
    expect(await first.json()).toEqual({ status: "ok", time: "2026-03-28T23:30:00.000Z", version });
    expect(await second.json()).toEqual({
      status: "ok",
      time: "2026-03-29T01:30:00.000Z",
      version,
    });
  });

  it.each([
    { state: "refuses connections", listening: false },
    { state: "accepts connections but never answers", listening: true },
  ])("fails when the database server $state", async ({ listening }) => {
    const server = createServer().listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    if (listening) {
      onTestFinished(() => void server.close());
    } else {
      server.close();
      await once(server, "close");
    }
    const { db } = createDatabase(`postgres://popcue@127.0.0.1:${port}/popcue`);
    const app = createTestApp({ db, now: () => new Date("2026-03-28T23:30:00Z") });

    const response = await app.request("/api/health");

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "unavailable" });
  });
});
