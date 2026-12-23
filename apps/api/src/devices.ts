import { type AppLanguage, type DeviceError, deviceUpdateSchema } from "@popcue/contracts";
import { and, type Database, device, eq, ne, session, type Transaction } from "@popcue/db";
import type { PushSender } from "@popcue/push";
import { Hono } from "hono";
import { validator } from "hono/validator";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import type { SessionVariables } from "./session.ts";

// Time to close the app, because a test in front of the open app proves little.
const testDelayMs = 10_000;

const texts: Record<AppLanguage, typeof en> = { en, de };

const deviceUpdate = validator("json", (value, c) => {
  const { data } = deviceUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies DeviceError, 400);
});

// Returns the phones on which a user gets notifications.
export function readDevices(db: Database | Transaction, userId: string) {
  return db
    .select({
      sessionId: device.sessionId,
      pushToken: device.pushToken,
      language: device.language,
    })
    .from(device)
    .innerJoin(session, eq(session.id, device.sessionId))
    .where(eq(session.userId, userId));
}

export function createDeviceRoutes(
  db: Database,
  push: PushSender,
  wait: (milliseconds: number) => Promise<void>,
) {
  async function sendTestNotification(userId: string): Promise<void> {
    await wait(testDelayMs);
    // Read only now, because somebody can sign out while the server waits.
    const devices = await readDevices(db, userId);
    const results = await push.send(
      devices.map(({ pushToken, language }) => ({
        to: pushToken,
        ...texts[language].testNotification,
      })),
    );
    for (const result of results) {
      if (!result.isAccepted) {
        console.error(`A test notification was not accepted: ${result.reason}`);
      }
    }
  }

  return new Hono<{ Variables: SessionVariables }>()
    .put("/current", deviceUpdate, async (c) => {
      const { pushToken, language } = c.req.valid("json");
      const sessionId = c.get("sessionId");
      await db.transaction(async (transaction) => {
        // The phone belongs to whoever signed in on it last, also when nobody signed out before.
        await transaction
          .delete(device)
          .where(and(eq(device.pushToken, pushToken), ne(device.sessionId, sessionId)));
        await transaction
          .insert(device)
          .values({ sessionId, pushToken, language })
          .onConflictDoUpdate({ target: device.sessionId, set: { pushToken, language } });
      });
      return c.body(null, 204);
    })
    .post("/test-notification", async (c) => {
      const userId = c.get("userId");
      const devices = await readDevices(db, userId);
      if (devices.length === 0) {
        return c.json({ error: "no_device" } satisfies DeviceError, 409);
      }
      sendTestNotification(userId).catch((error) =>
        console.error("Sending a test notification failed", error),
      );
      return c.body(null, 202);
    });
}
