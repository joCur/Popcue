import { account, type Database, user } from "@popcue/db";
import { hashPassword } from "better-auth/crypto";

const id = "test-user";
const email = "test@example.com";

// The only user who can sign in with email and password, and only where that is switched on.
export async function saveTestUser(
  db: Database,
  { password, now }: { password: string; now: Date },
): Promise<void> {
  const passwordHash = await hashPassword(password);
  const dates = { createdAt: now, updatedAt: now };
  await db.transaction(async (transaction) => {
    await transaction
      .insert(user)
      .values({ id, name: "Test User", email, ...dates })
      .onConflictDoNothing();
    await transaction
      .insert(account)
      .values({
        id,
        userId: id,
        providerId: "credential",
        accountId: id,
        password: passwordHash,
        ...dates,
      })
      .onConflictDoUpdate({ target: account.id, set: { password: passwordHash, updatedAt: now } });
  });
}
