import { expect, type Page, test } from "@playwright/test";
import { createDatabase, settings, watchlistEntry } from "@popcue/db";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { english, french } = tmdbFilms;

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

async function chooseDefault(page: Page, days: number) {
  await page.goto("/settings");
  const answer = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/settings") && response.request().method() === "PATCH",
  );
  await page.getByTestId(`default-lead-time-${days}`).click();
  await answer;
}

test("a new account has a default of four weeks, which can be changed", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/settings");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(page.getByTestId("default-lead-time-28")).toBeChecked();

  await chooseDefault(page, 14);

  await expect(page.getByTestId("default-lead-time-14")).toBeChecked();
  await page.reload();
  await expect(page.getByTestId("default-lead-time-14")).toBeChecked();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
});

test("the lead time of a film applies to that film alone and can be reset to the default", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  // Without a date there, the films never count as started, whenever this test runs.
  await db.insert(settings).values({ userId, country: "BR", countryChangedAt: new Date() });
  for (const { id } of [french, english]) {
    await page.goto(`/film/${id}`);
    await expect(page.getByTestId("film-title")).toBeVisible();
    await expect(page.getByTestId("film-reminder")).toHaveCount(0);
    await page.getByTestId("save-film").click();
    await expect(page.getByTestId("film-lead-time-default")).toBeChecked();
  }

  const answer = page.waitForResponse(
    (response) => response.request().method() === "PATCH" && response.ok(),
  );
  await page.getByTestId("film-lead-time-56").click();
  await expect(page.getByTestId("film-lead-time-56")).toBeChecked();
  await answer;
  await page.reload();
  await expect(page.getByTestId("film-lead-time-56")).toBeChecked();
  await expect(page.getByTestId("film-lead-time-default")).not.toBeChecked();
  await page.goto(`/film/${french.id}`);
  await expect(page.getByTestId("film-lead-time-default")).toBeChecked();

  await page.goto(`/film/${english.id}`);
  await page.getByTestId("film-lead-time-default").click();
  await expect(page.getByTestId("film-lead-time-default")).toBeChecked();
  await expect(page.getByTestId("film-lead-time-56")).not.toBeChecked();
});

test("another default moves the reminders of the films without a lead time of their own", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  // Without a date there, the films never count as started, whenever this test runs.
  await db.insert(settings).values({ userId, country: "BR", countryChangedAt: new Date() });
  await db.insert(watchlistEntry).values([
    { userId, filmId: french.id, savedAt: new Date() },
    { userId, filmId: english.id, savedAt: new Date(), leadTimeDays: 7 },
  ]);
  const readReminder = async (id: number) => {
    await page.goto(`/film/${id}`);
    return page.getByTestId("film-reminder-time");
  };
  await expect(await readReminder(french.id)).toContainText("4");
  await expect(await readReminder(english.id)).toContainText("1");

  await chooseDefault(page, 56);

  await expect(await readReminder(french.id)).toContainText("8");
  await expect(await readReminder(english.id)).toContainText("1");
});
