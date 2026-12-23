import { expect, type Page, test } from "@playwright/test";
import { createDatabase, film, settings, watchlistEntry } from "@popcue/db";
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

// Has a day in the United States only, and nobody else has saved the film.
async function saveFilm(
  userId: string,
  { id, daysLeft, leadTimeDays }: { id: number; daysLeft: number; leadTimeDays: number | null },
) {
  const date = new Date(Date.now() + daysLeft * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const stored = {
    titles: { en: `Film ${id}` },
    releases: { US: [{ type: "theatrical" as const, date }] },
    updatedAt: new Date(),
  };
  // An earlier run in the same database leaves the film with the day of back then.
  await db
    .insert(film)
    .values({ id, ...stored })
    .onConflictDoUpdate({ target: film.id, set: stored });
  await db.insert(watchlistEntry).values({ userId, filmId: id, savedAt: new Date(), leadTimeDays });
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
  await saveFilm(userId, { id: 9100031, daysLeft: 40, leadTimeDays: null });
  await saveFilm(userId, { id: 9100032, daysLeft: 45, leadTimeDays: 14 });
  const readReminder = async (id: number) => {
    const band = page.getByTestId(`film-${id}`);
    if ((await band.getAttribute("aria-expanded")) === "false") {
      await band.click();
    }
    await expect(page.getByTestId(`film-${id}-date`)).toBeVisible();
    await expect(band).toHaveAttribute("aria-expanded", "true");
    return page.getByTestId(`film-${id}-reminder`);
  };

  await page.goto("/");
  await expect(await readReminder(9100031)).toBeVisible();
  const own = await (await readReminder(9100032)).textContent();

  // Eight weeks before the release have passed for both.
  await chooseDefault(page, 56);
  await page.goto("/");

  await expect(await readReminder(9100032)).toHaveText(own ?? "");
  await expect(await readReminder(9100031)).toHaveCount(0);
});
