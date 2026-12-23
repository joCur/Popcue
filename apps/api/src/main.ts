import { setTimeout } from "node:timers/promises";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createDatabase } from "@popcue/db";
import { runMigrations } from "@popcue/db/migrate";
import { createTmdbSource } from "@popcue/movies";
import { createExpoPush } from "@popcue/push";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { createAuthSettings, loadConfig } from "./config.ts";
import { createPrivacyPage } from "./privacy.ts";
import { saveTestUser } from "./test-user.ts";

const config = loadConfig(process.env);
const { db } = createDatabase(config.DATABASE_URL);

const now = () => new Date();

await runMigrations(db);
if (config.DEVELOPMENT_SIGN_IN_PASSWORD) {
  await saveTestUser(db, { password: config.DEVELOPMENT_SIGN_IN_PASSWORD, now: now() });
}

const app = createApp({
  db,
  now,
  wait: (milliseconds) => setTimeout(milliseconds),
  auth: createAuthSettings(config, now),
  films: createTmdbSource({ token: config.TMDB_API_KEY, fetch }),
  push: createExpoPush({ fetch }),
});
const server = new Hono().route("/", app).route("/", createPrivacyPage(config.PRIVACY_CONTACT));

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
