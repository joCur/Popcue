import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { english, french, withoutPoster } = tmdbFilms;

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

test.beforeEach(async ({ page }) => {
  await page.route("https://image.tmdb.org/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="3"/>',
    }),
  );
});

async function openSearch(page: Page) {
  await page.goto("/discover");
  return page.getByTestId("search-film");
}

function recordSearches(page: Page): (string | null)[] {
  const searches: (string | null)[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/films") {
      searches.push(url.searchParams.get("query"));
    }
  });
  return searches;
}

test("films appear at a pause in typing, from the second character on", async ({ page }) => {
  const searches = recordSearches(page);
  await page.clock.install();
  const field = await openSearch(page);
  await expect(field).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);

  await field.fill("l");
  await page.clock.runFor(5_000);
  for (const text of ["li", "light", "lighthouse"]) {
    await field.fill(text);
    await page.clock.runFor(100);
  }
  await page.clock.resume();

  await expect(page.getByTestId(`film-${english.id}`)).toBeVisible();
  expect(searches).toEqual(["lighthouse"]);
});

test("a film shows its poster, its title and the date in the country, or else the year", async ({
  page,
}) => {
  const field = await openSearch(page);
  await field.fill("the");

  const withDate = page.getByTestId(`film-${english.id}`);
  await expect(withDate).toContainText(english.title);
  await expect(withDate.getByTestId(/-poster$/)).toBeVisible();
  // Its only release is in France, and the device is an American one.
  await expect(page.getByTestId(`film-${french.id}-date`)).toHaveText("2027");
  // It started in 1987, and in the United States a year later.
  await expect(page.getByTestId(`film-${withoutPoster.id}-date`)).toContainText("1988");
});

test("the dates follow the country of the device and, once signed in, that of the account", async ({
  page,
  context,
  baseURL,
}) => {
  // This sets only the clock of the browser. The one of the server makes no difference, because the
  // film has a single release in each of these countries.
  await page.clock.setFixedTime(new Date("2027-01-10T12:00:00"));
  const expectDaysLeft = async (days: string) => {
    const field = await openSearch(page);
    await field.fill("lighthouse");
    await expect(page.getByTestId(`film-${english.id}`)).toContainText(days);
  };
  await expectDaysLeft("33");

  await signInToNewAccount(db, context, baseURL);
  await page.goto("/country");
  await page.getByTestId("country-JP").click();
  await expect(page.getByTestId("country-screen")).toHaveCount(0);
  await expectDaysLeft("68");
});

test("a search without a match says so", async ({ page }) => {
  const field = await openSearch(page);
  await field.fill("submarine");

  await expect(page.getByTestId("no-film")).toBeVisible();
});

test("a failed search can be repeated without typing again", async ({ page }) => {
  await page.route("**/api/films?*", (route) => route.abort());
  const field = await openSearch(page);
  await field.fill("lighthouse");
  await expect(page.getByTestId("search-failed")).toBeVisible();

  await page.unroute("**/api/films?*");
  await page.getByTestId("retry-search").click();

  await expect(page.getByTestId(`film-${english.id}`)).toBeVisible();
  await expect(page.getByTestId("search-failed")).toHaveCount(0);
  await expect(field).toHaveValue("lighthouse");
});
