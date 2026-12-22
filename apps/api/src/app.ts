import type { HealthResponse } from "@popcue/contracts";
import { type Database, pingDatabase } from "@popcue/db";
import { Hono } from "hono";
import manifest from "../package.json" with { type: "json" };

const { version } = manifest;

export function createApp({
  db,
  now,
}: {
  db: Database;
  // The only source of the current time, so that tests decide what time it is.
  now: () => Date;
}) {
  return new Hono().basePath("/api").get("/health", async (c) => {
    const time = now().toISOString();
    try {
      await pingDatabase(db);
    } catch (error) {
      console.error("The database is not reachable", error);
      return c.json({ status: "unavailable", time, version } satisfies HealthResponse, 503);
    }
    return c.json({ status: "ok", time, version } satisfies HealthResponse, 200);
  });
}

export type AppType = ReturnType<typeof createApp>;
