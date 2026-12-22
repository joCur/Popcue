import { randomUUID } from "node:crypto";
import { createDatabase } from "@popcue/db";
import { runMigrations } from "@popcue/db/migrate";

// Every caller gets a migrated database of its own, so test files run in parallel and never touch
// the data in the database that DATABASE_URL names.
export async function createTestDatabase() {
  const serverUrl = process.env.DATABASE_URL;
  if (!serverUrl) {
    throw new Error("API tests need DATABASE_URL to point to a PostgreSQL server");
  }
  const name = `popcue_test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(serverUrl);
  url.pathname = name;

  const server = createDatabase(serverUrl);
  await server.db.execute(`create database ${name}`);
  const { db, close } = createDatabase(url.href);
  await runMigrations(db);

  return {
    db,
    drop: async () => {
      await close();
      await server.db.execute(`drop database ${name}`);
      await server.close();
    },
  };
}
