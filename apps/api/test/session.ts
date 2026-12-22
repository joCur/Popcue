import { randomUUID } from "node:crypto";
import { type Database, session, user } from "@popcue/db";
import { makeSignature } from "better-auth/crypto";
import { authSettings } from "./app.ts";

export async function createUser(db: Database): Promise<string> {
  const id = randomUUID();
  const now = new Date();
  await db
    .insert(user)
    .values({ id, name: "Ada", email: `${id}@example.com`, createdAt: now, updatedAt: now });
  return id;
}

// Signs a user in without Apple or Google and returns the cookie their app would send.
export async function createSession(
  db: Database,
  { userId, expiresAt }: { userId: string; expiresAt: Date },
): Promise<string> {
  const token = randomUUID();
  const now = new Date();
  await db
    .insert(session)
    .values({ id: randomUUID(), userId, token, expiresAt, createdAt: now, updatedAt: now });
  return sessionCookie(token, authSettings.secret);
}

export async function sessionCookie(token: string, secret: string): Promise<string> {
  const signature = await makeSignature(token, secret);
  return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}
