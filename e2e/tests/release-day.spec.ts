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

// The films of these tests are among those that the server finds, because their pages show them.
const filmPage = (page: Page) => page.getByTestId("film-screen");

// Opens the page of a film from the watchlist, whose own celebration is over.
async function openFilm(page: Page, id: number) {
  await page.getByTestId(`film-${id}`).click();
  await expect(filmPage(page)).toBeVisible();
}

test("popcorn celebrates every time the page of a film that starts today opens", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200033: { US: 0 }, 9200034: { US: 1 } }, timeZone);
  await page.clock.install();
  await page.goto("/film/9200033");
  await expect(celebration(page)).toHaveCount(1);
  await page.clock.pauseAt(Date.now() + 5_000);
  while ((await pieces(page).count()) < 40) {
    await page.clock.runFor(100);
  }
  while (!(await page.getByTestId("usher").count())) {
    await page.clock.runFor(500);
  }
  await page.clock.runFor(8_000);
  await expect(celebration(page)).toHaveCount(0);

  // It has been celebrated, so the watchlist stays calm.
  await page.clock.resume();
  await page.goto("/");
  await expect(page.getByTestId("film-9200033")).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(celebration(page)).toHaveCount(0);

  await openFilm(page, 9200034);
  await page.clock.runFor(5_000);
  await expect(celebration(page)).toHaveCount(0);
  await page.goBack();
  await openFilm(page, 9200033);
  await page.clock.runFor(2_000);
  await expect(celebration(page)).toHaveCount(1);
});

test("the popcorn on the page of a film disappears for good when the film is removed", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200035: { US: 0 } }, timeZone);
  await page.goto("/");
  await expect(celebration(page)).toHaveCount(1);
  await openFilm(page, 9200035);
  await expect(filmPage(page).getByTestId("release-day")).toHaveCount(1);

  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("film-removed")).toBeVisible();
  await expect(filmPage(page).getByTestId("release-day")).toHaveCount(0);
  await page.getByTestId("film-removed-action").click();
  await expect(page.getByTestId("save-film")).toBeChecked();
  await page.waitForTimeout(2_000);
  await expect(filmPage(page).getByTestId("release-day")).toHaveCount(0);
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
  await page.getByTestId("film-9200031").click();
  await page.clock.runFor(10_000);
  await expect(page.getByTestId("film-screen")).toBeVisible();
  await expect(celebration(page)).toHaveCount(0);
});
