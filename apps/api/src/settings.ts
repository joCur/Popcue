import { type SettingsError, type SettingsResponse, settingsUpdateSchema } from "@popcue/contracts";
import { type Database, eq, ne, settings } from "@popcue/db";
import { Hono } from "hono";
import { validator } from "hono/validator";
import type { SessionVariables } from "./session.ts";

const settingsUpdate = validator("json", (value, c) => {
  const { data } = settingsUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies SettingsError, 400);
});

export function createSettingsRoutes(db: Database, now: () => Date) {
  return new Hono<{ Variables: SessionVariables }>()
    .get("/", async (c) => {
      const [saved] = await db
        .select({ country: settings.country })
        .from(settings)
        .where(eq(settings.userId, c.get("userId")));
      return c.json({ country: saved?.country ?? null } satisfies SettingsResponse, 200);
    })
    .patch("/", settingsUpdate, async (c) => {
      const { country } = c.req.valid("json");
      const change = { country, countryChangedAt: now() };
      await db
        .insert(settings)
        .values({ userId: c.get("userId"), ...change })
        // Saving the same country again is no change, and reminders depend on when the last one was.
        .onConflictDoUpdate({
          target: settings.userId,
          set: change,
          setWhere: ne(settings.country, country),
        });
      return c.json({ country } satisfies SettingsResponse, 200);
    });
}
