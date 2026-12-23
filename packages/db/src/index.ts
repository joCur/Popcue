import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

// The API builds its own filters without depending on Drizzle itself.
export {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
export {
  account,
  delivery,
  device,
  film,
  notification,
  session,
  settings,
  user,
  verification,
  watchlistEntry,
} from "./schema.ts";

const pingTimeoutMs = 3000;

export function createDatabase(databaseUrl: string) {
  // Drizzle's migrator issues CREATE ... IF NOT EXISTS on every start, and PostgreSQL answers each
  // with a notice that would otherwise be printed.
  const client = postgres(databaseUrl, { onnotice: () => {} });
  return {
    db: drizzle(client, { schema }),
    close: () => client.end(),
  };
}

export type Database = ReturnType<typeof createDatabase>["db"];

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function pingDatabase(db: Database): Promise<void> {
  // Without a limit, a server that accepts connections but never answers would block the caller.
  await db.$client`select 1`.signal(AbortSignal.timeout(pingTimeoutMs));
}
