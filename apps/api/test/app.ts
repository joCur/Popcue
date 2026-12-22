import type { Database } from "@popcue/db";
import { createApp } from "../src/app.ts";
import type { AuthSettings } from "../src/auth.ts";

export const authSettings: AuthSettings = {
  publicUrl: "http://localhost:3000",
  secret: "a-secret-only-for-tests-with-32-characters",
  apple: null,
  google: null,
  developmentSignIn: false,
};

export function createTestApp({
  db,
  now = () => new Date(),
  auth,
}: {
  db: Database;
  now?: () => Date;
  auth?: Partial<AuthSettings>;
}) {
  return createApp({ db, now, auth: { ...authSettings, ...auth } });
}
