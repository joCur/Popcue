import type { BrowserContext } from "@playwright/test";
import type { Database } from "@popcue/db";
import { createSession, createUser } from "../apps/api/test/session.ts";

// Gives a test a user of its own, so that it does not change the one the other tests share.
export async function signInToNewAccount(
  db: Database,
  context: BrowserContext,
  baseURL: string | undefined,
): Promise<string> {
  const userId = await createUser(db);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  const [name = "", value = ""] = (await createSession(db, { userId, expiresAt })).split("=");
  await context.addCookies([{ name, value, url: baseURL ?? "" }]);
  return userId;
}
