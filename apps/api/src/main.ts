import { setTimeout } from "node:timers/promises";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createDatabase } from "@popcue/db";
import { runMigrations } from "@popcue/db/migrate";
import { createTmdbSource, withFilmCache } from "@popcue/movies";
import { createExpoPush } from "@popcue/push";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { createAuthSettings, loadConfig } from "./config.ts";
import { createDailyRun, repeatDailyRun } from "./daily-run.ts";
import { createPrivacyPage } from "./privacy.ts";
import { saveTestUser } from "./test-user.ts";

const config = loadConfig(process.env);
const { db } = createDatabase(config.DATABASE_URL);

const now = () => new Date();
const wait = (milliseconds: number) => setTimeout(milliseconds);

await runMigrations(db);
if (config.DEVELOPMENT_SIGN_IN_PASSWORD) {
  await saveTestUser(db, { password: config.DEVELOPMENT_SIGN_IN_PASSWORD, now: now() });
}

// Shared with the daily run, so that saving a film never brings back dates older than those the run
// has stored.
const films = withFilmCache(createTmdbSource({ token: config.TMDB_API_KEY, fetch }), now);
const push = createExpoPush({ fetch });
const app = createApp({
  db,
  now,
  wait,
  auth: createAuthSettings(config, now),
  films,
  push,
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

repeatDailyRun(createDailyRun({ db, films, push, now }), wait);
