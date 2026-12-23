import { expect, type Page, test } from "@playwright/test";
import { createDatabase, film, watchlistEntry } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

// Its day differs from the one of the server for most of the time.
const timeZone = "Pacific/Kiritimati";
const dayMs = 24 * 60 * 60 * 1000;

test.use({ timezoneId: timeZone });

// Returns a calendar day where the user is.
function dayFromToday(days: number): string {
  const instant = new Date(Date.now() + days * dayMs);
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
}

// Saves films that nobody else has, given the days until their release by country.
async function saveFilms(userId: string, films: Record<number, Record<string, number>>) {
  for (const [id, daysByCountry] of Object.entries(films)) {
    const filmId = Number(id);
    const stored = {
      titles: { en: `Film ${id}` },
      releases: Object.fromEntries(
        Object.entries(daysByCountry).map(([country, days]) => [
          country,
          [{ type: "theatrical" as const, date: dayFromToday(days) }],
        ]),
      ),
      updatedAt: new Date(),
    };
    // An earlier run in the same database leaves the film with the days of back then.
    await db
      .insert(film)
      .values({ id: filmId, ...stored })
      .onConflictDoUpdate({ target: film.id, set: stored });
    await db.insert(watchlistEntry).values({ userId, filmId, savedAt: new Date() });
  }
}

const bands = (page: Page) => page.getByTestId("watchlist").getByTestId(/^film-\d+$/);

async function readOrder(page: Page): Promise<(string | null)[]> {
  return bands(page).evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-testid")),
  );
}

// The number of days left, or the word in its place.
const daysOf = (page: Page, id: number) => page.getByTestId(`film-${id}-days`);

async function measureHeights(page: Page): Promise<number[]> {
  return bands(page).evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().height),
  );
}

test("the next release comes first and is open, and the films that are out come last", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilms(userId, {
    9100001: { US: -3 },
    9100002: { US: 200 },
    9100003: { DE: 5 },
    9100004: { US: 12 },
    9100005: { US: 40 },
  });

  await page.goto("/");

  await expect(bands(page)).toHaveCount(5);
  expect(await readOrder(page)).toEqual([
    "film-9100004",
    "film-9100005",
    "film-9100002",
    "film-9100003",
    "film-9100001",
  ]);
  await expect(daysOf(page, 9100004)).toHaveText("12");
  await expect(daysOf(page, 9100005)).toHaveText("40");
  await expect(daysOf(page, 9100002)).toHaveText("200");
  await expect(daysOf(page, 9100003)).toHaveCount(0);
  await expect(page.getByTestId("film-9100003-date")).toHaveText(/\S/);
  await expect(page.getByTestId("films-out").getByTestId("film-9100001")).toBeVisible();
  await expect(page.getByTestId("films-out").getByTestId("film-9100003")).toHaveCount(0);

  const next = page.getByTestId("film-9100004");
  await expect(next).toHaveAttribute("aria-expanded", "true");
  await next.click();
  await expect(next).toHaveAttribute("aria-expanded", "false");
  const [near = 0, later = 0, distant = 0, open = 0, out = 0] = await measureHeights(page);
  expect(near).toBeGreaterThan(later);
  expect(later).toBeGreaterThan(distant);
  expect(distant).toBeGreaterThan(open);
  expect(open).toBe(out);
});

test("a film that starts today says so instead of a number, also once the day has come", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilms(userId, { 9100011: { US: 0 }, 9100012: { US: 1 }, 9100013: { US: -1 } });
  await page.clock.install();

  await page.goto("/");

  await expect(daysOf(page, 9100011)).toHaveText(/^\D+$/);
  await expect(daysOf(page, 9100012)).toHaveText("1");
  await expect(page.getByTestId("films-out").getByTestId("film-9100013")).toBeVisible();
  await expect(page.getByTestId("films-out").getByTestId("film-9100011")).toHaveCount(0);

  await page.clock.fastForward(dayMs);
  await expect(daysOf(page, 9100012)).toHaveText(/^\D+$/);
});

test("another country changes the dates, the order and the days left", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilms(userId, { 9100021: { US: 10, JP: 50 }, 9100022: { US: 30, JP: 20 } });
  await page.goto("/");
  await expect(daysOf(page, 9100021)).toHaveText("10");
  expect(await readOrder(page)).toEqual(["film-9100021", "film-9100022"]);

  await page.getByTestId("open-settings").click();
  await page.getByTestId("open-countries").click();
  await page.getByTestId("country-JP").click();
  await page.goBack();

  await expect(daysOf(page, 9100021)).toHaveText("50");
  await expect(daysOf(page, 9100022)).toHaveText("20");
  expect(await readOrder(page)).toEqual(["film-9100022", "film-9100021"]);
});

test("an empty watchlist leads to Discover", async ({ page, context, baseURL }) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/");

  await page.getByTestId("find-films").click();

  await expect(page).toHaveURL("/discover");
  await expect(page.getByTestId("search-film")).toBeVisible();
});
