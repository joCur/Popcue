import { serve } from "@hono/node-server";
import { createDatabase } from "@popcue/db";
import { runMigrations } from "@popcue/db/migrate";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig(process.env);
const { db } = createDatabase(config.DATABASE_URL);

await runMigrations(db);

const app = createApp({ db, now: () => new Date() });

serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  console.log(`Popcue listens on port ${info.port} and is reached at ${config.PUBLIC_URL}`);
});
