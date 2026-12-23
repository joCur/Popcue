import {
  initialLeadTime,
  type SettingsError,
  type SettingsResponse,
  settingsUpdateSchema,
} from "@popcue/contracts";
import { type Database, eq, settings, sql } from "@popcue/db";
import { Hono } from "hono";
import { validator } from "hono/validator";
import type { SessionVariables } from "./session.ts";

const settingsUpdate = validator("json", (value, c) => {
  const { data } = settingsUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies SettingsError, 400);
});

const initialSettings: SettingsResponse = { country: null, leadTimeDays: initialLeadTime };

export function createSettingsRoutes(db: Database, now: () => Date) {
  async function readSettings(userId: string): Promise<SettingsResponse> {
    const [saved] = await db
      .select({ country: settings.country, leadTimeDays: settings.leadTimeDays })
      .from(settings)
      .where(eq(settings.userId, userId));
    return saved ?? initialSettings;
  }

  return new Hono<{ Variables: SessionVariables }>()
    .get("/", async (c) => c.json(await readSettings(c.get("userId")), 200))
    .patch("/", settingsUpdate, async (c) => {
      const { country, leadTimeDays, timeZone } = c.req.valid("json");
      const userId = c.get("userId");
      await db
        .insert(settings)
        .values({
          userId,
          ...(leadTimeDays && { leadTimeDays }),
          ...(timeZone && { timeZone }),
          ...(country && { country, countryChangedAt: now() }),
        })
        .onConflictDoUpdate({
          target: settings.userId,
          set: {
            ...(leadTimeDays && { leadTimeDays }),
            ...(timeZone && { timeZone }),
            ...(country && {
              country,
              // Saving the same country again is no change, and reminders depend on when the last
              // one was.
              countryChangedAt: sql`case when ${settings.country} is distinct from excluded.country then excluded.country_changed_at else ${settings.countryChangedAt} end`,
            }),
          },
        });
      return c.json(await readSettings(userId), 200);
    });
}
