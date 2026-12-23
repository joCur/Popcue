import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";
import { saveFilmsFor } from "../saved-films.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

const timeZone = "America/New_York";
const dayMs = 24 * 60 * 60 * 1000;

test.use({ timezoneId: timeZone, viewport: { width: 390, height: 844 } });

const celebration = (page: Page) => page.getByTestId("release-day");
const pieces = (page: Page) => celebration(page).getByTestId(/^popcorn-\d+$/);

// Lets a test decide how much time passes.
async function holdTime(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
}

test("popcorn celebrates once that saved films start today", async ({ page, context, baseURL }) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(
    db,
    userId,
    { 9200011: { US: 0 }, 9200012: { US: 0 }, 9200013: { US: 1 }, 9200014: { US: 20 } },
    timeZone,
  );
  await page.clock.install();
  await page.goto("/");
  await expect(celebration(page)).toHaveCount(1);
  await page.clock.pauseAt(Date.now() + 5_000);
  // How long the outburst and the last flights take is a matter of chance.
  while ((await pieces(page).count()) < 40) {
    await page.clock.runFor(100);
  }
  await page.clock.runFor(1_000);

  const middles = await pieces(page).evaluateAll((all) =>
    all.map((piece) => {
      const { left, right } = piece.getBoundingClientRect();
      return (left + right) / 2;
    }),
  );
  expect(middles).toHaveLength(40);
  expect(middles.filter((x) => x < 195).length).toBeGreaterThan(5);
  expect(middles.filter((x) => x > 195).length).toBeGreaterThan(5);
  // The bucket and the heap cover parts of it, but never catch a tap.
  await page.getByTestId("film-9200014").click({ trial: true });

  while (!(await page.getByTestId("usher").count())) {
    await page.clock.runFor(500);
  }
  await page.clock.runFor(8_000);
  await expect(celebration(page)).toHaveCount(0);

  await page.clock.resume();
  await page.reload();
  await expect(page.getByTestId("film-9200011")).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(celebration(page)).toHaveCount(0);

  await page.clock.fastForward(dayMs);
  await page.clock.runFor(2_000);
  await expect(celebration(page)).toHaveCount(1);
});

test("the celebration waits until the watchlist is open", async ({ page, context, baseURL }) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200021: { US: 0 } }, timeZone);
  await page.goto("/");
  await page.getByTestId("tab-discover").click();
  await expect(page.getByTestId("suggestions")).toBeVisible();
  await holdTime(page);

  await page.clock.runFor(10_000);
  await expect(celebration(page)).toHaveCount(0);
  await page.getByTestId("tab-watchlist").click();
  await page.clock.runFor(2_000);
  await expect(celebration(page)).toHaveCount(1);
});

test("nothing celebrates for whoever reduced motion", async ({ page, context, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200031: { US: 0 } }, timeZone);
  await page.goto("/");
  await expect(page.getByTestId("film-9200031-days")).toHaveText(/^\D+$/);
  await holdTime(page);

  await page.clock.runFor(10_000);
  await expect(celebration(page)).toHaveCount(0);
});
