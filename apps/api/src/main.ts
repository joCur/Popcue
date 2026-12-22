import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createDatabase } from "@popcue/db";
import { runMigrations } from "@popcue/db/migrate";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig(process.env);
const { db } = createDatabase(config.DATABASE_URL);

await runMigrations(db);

const server = new Hono().route("/", createApp({ db, now: () => new Date() }));

if (config.WEB_DIST_DIR) {
  const root = config.WEB_DIST_DIR;
  server.all("/api/*", (c) => c.notFound());
  server.get("*", serveStatic({ root }));
  // The router in the browser knows the pages, so every other address gets the app.
  server.get("*", serveStatic({ root, path: "index.html" }));
}

serve({ fetch: server.fetch, port: config.PORT }, (info) => {
  console.log(`Popcue listens on port ${info.port} and is reached at ${config.PUBLIC_URL}`);
});
