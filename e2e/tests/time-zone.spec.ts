import { expect, test } from "@playwright/test";
import { createDatabase, eq, settings } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const timeZone = "Pacific/Auckland";

const { db, close } = createDatabase(databaseUrl);

test.use({ timezoneId: timeZone });

test.afterAll(() => close());

test("the server learns the time zone of the device, so that reminders come at 10:00 there", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);

  await page.goto("/");

  await expect
    .poll(async () => {
      const [saved] = await db
        .select({ timeZone: settings.timeZone })
        .from(settings)
        .where(eq(settings.userId, userId));
      return saved?.timeZone;
    })
    .toBe(timeZone);
});
