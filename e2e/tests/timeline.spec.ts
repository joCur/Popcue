import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { firstUpcomingFilm, lastUpcomingFilm, upcomingFilms } from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";
import { saveFilmsFor } from "../saved-films.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

const timeZone = "UTC";

// The country where only the invented films have a release.
test.use({ locale: "pt-BR", timezoneId: timeZone, viewport: { width: 390, height: 844 } });

// Four films start on each day. Two of the third day are popular, two are not.
const thirdDay = firstUpcomingFilm + 8;

const timeline = (page: Page) => page.getByTestId("timeline");
const film = (page: Page, id: number) => timeline(page).getByTestId(`film-${id}`);
const days = (page: Page) => timeline(page).getByTestId(/^day-/);
const largeFilms = (page: Page) =>
  days(page)
    .nth(2)
    .getByTestId(/^film-\d+$/);
const foldedLine = (page: Page, day: number) =>
  days(page)
    .nth(day)
    .getByTestId(/^folded-/);

const readTestIds = (elements: Element[]) =>
  elements.map((element) => element.getAttribute("data-testid"));

test("the films to come stand by week and day, up to the last one", async ({ page }) => {
  await page.goto("/soon");
  await expect(film(page, lastUpcomingFilm)).toHaveCount(0);

  await expect(async () => {
    await days(page).last().scrollIntoViewIfNeeded();
    await expect(film(page, lastUpcomingFilm)).toBeInViewport({ timeout: 200 });
  }).toPass();

  const shown = await days(page).evaluateAll(readTestIds);
  expect(shown).toHaveLength(upcomingFilms / 4);
  expect(shown).toEqual(shown.toSorted());
  const weeks = timeline(page).getByTestId(/^week-/);
  const inWeeks = [];
  for (const week of await weeks.all()) {
    const start = Date.parse((await week.getAttribute("data-testid"))?.replace("week-", "") ?? "");
    for (const day of await week.getByTestId(/^day-/).evaluateAll(readTestIds)) {
      const daysSinceStart = (Date.parse(day?.replace("day-", "") ?? "") - start) / 86_400_000;
      expect(daysSinceStart).toBeGreaterThanOrEqual(0);
      expect(daysSinceStart).toBeLessThan(7);
      inWeeks.push(day);
    }
  }
  expect(inWeeks).toEqual(shown);
});

test("the timeline goes on when the screen is measured only after the first films are there", async ({
  page,
}) => {
  // React Native for the web handles a new size in a timer. Here, all of them wait for the test.
  await page.addInitScript(() => {
    const { ResizeObserver: Observer, setTimeout: startTimer } = window;
    const waiting: TimerHandler[] = [];
    window.ResizeObserver = class extends Observer {
      constructor(onResize: ResizeObserverCallback) {
        super((entries, observer) => {
          window.setTimeout = ((handler: TimerHandler) =>
            waiting.push(handler)) as typeof window.setTimeout;
          onResize(entries, observer);
          window.setTimeout = startTimer;
        });
      }
    };
    window.addEventListener("measure", () => {
      for (const handler of waiting.splice(0)) {
        startTimer(handler);
      }
    });
  });
  await page.goto("/soon");
  await expect(days(page)).toHaveCount(1);

  await page.evaluate(() => window.dispatchEvent(new Event("measure")));

  await expect(days(page).nth(1)).toBeVisible();
});

test("popular films are large, and the others are behind a line that says how many there are", async ({
  page,
}) => {
  await page.goto("/soon");
  await expect(foldedLine(page, 0)).toContainText("4");
  await expect(
    days(page)
      .first()
      .getByTestId(/^film-\d+$/),
  ).toHaveCount(0);
  await expect(largeFilms(page)).toHaveCount(2);
  expect(await largeFilms(page).evaluateAll(readTestIds)).toEqual([
    `film-${thirdDay + 3}`,
    `film-${thirdDay + 2}`,
  ]);
  await expect(foldedLine(page, 2)).toContainText("2");
  await expect(foldedLine(page, 2)).toHaveAttribute("aria-expanded", "false");

  await foldedLine(page, 2).click();
  await expect(foldedLine(page, 2)).toHaveAttribute("aria-expanded", "true");
  await expect(film(page, thirdDay + 1)).toBeVisible();
  await expect(film(page, thirdDay)).toBeVisible();

  await foldedLine(page, 2).click();
  await expect(largeFilms(page)).toHaveCount(2);

  await foldedLine(page, 2).click();
  await film(page, thirdDay).click();
  await expect(page.getByTestId("film-screen").getByTestId("film-title")).toHaveText(
    `Film ${thirdDay}`,
  );
});

test("a saved film is large, first on its day and outlined", async ({ page, context, baseURL }) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { [thirdDay]: { BR: 4 } }, timeZone);
  await page.goto("/soon");

  await expect(largeFilms(page)).toHaveCount(3);
  await expect(largeFilms(page).first()).toHaveAttribute("data-testid", `film-${thirdDay}`);
  await expect(film(page, thirdDay).getByTestId(/-outline$/)).toBeVisible();
  await expect(
    largeFilms(page)
      .nth(1)
      .getByTestId(/-outline$/),
  ).toHaveCount(0);
  await expect(foldedLine(page, 2)).toContainText("1");
});

// On iOS the page of a film grows out of its card, which therefore has to stay where it is.
test("saving and removing films moves none of them before somebody comes back to the tab", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { [thirdDay]: { BR: 4 } }, timeZone);
  await page.goto("/soon");
  await expect(largeFilms(page)).toHaveCount(3);
  await foldedLine(page, 2).click();
  const before = [thirdDay, thirdDay + 3, thirdDay + 2, thirdDay + 1].map((id) => `film-${id}`);
  await expect(largeFilms(page)).toHaveCount(4);
  expect(await largeFilms(page).evaluateAll(readTestIds)).toEqual(before);

  await timeline(page).getByTestId(`film-${thirdDay}-save`).click();
  await expect(timeline(page).getByTestId(`film-${thirdDay}-save`)).not.toBeChecked();
  await expect(film(page, thirdDay).getByTestId(/-outline$/)).toHaveCount(0);
  await film(page, thirdDay + 1).click();
  await page.getByTestId("film-screen").getByTestId("save-film").click();
  await expect(page.getByTestId("film-screen").getByTestId("save-film")).toBeChecked();
  await page.goBack();
  await expect(timeline(page).getByTestId(`film-${thirdDay + 1}-save`)).toBeChecked();
  expect(await largeFilms(page).evaluateAll(readTestIds)).toEqual(before);

  await page.getByTestId("tab-watchlist").click();
  await expect(page.getByTestId("watchlist").getByTestId(`film-${thirdDay + 1}`)).toBeVisible();
  await page.getByTestId("tab-soon").click();
  await expect(largeFilms(page).first()).toHaveAttribute("data-testid", `film-${thirdDay + 1}`);
});

test("a timeline that could not go on says so and goes on after another try", async ({ page }) => {
  const isFollowing = (url: URL) =>
    url.pathname === "/api/films/upcoming" && url.searchParams.has("cursor");
  let failed = 0;
  await page.route(isFollowing, (route) => {
    failed += 1;
    return route.abort();
  });
  await page.goto("/soon");
  await expect(page.getByTestId("timeline-failed")).toBeVisible();
  await expect(days(page).first()).toBeVisible();
  expect(failed).toBe(1);

  await page.unroute(isFollowing);
  await page.getByTestId("retry-timeline").click();

  await expect(page.getByTestId("timeline-failed")).toHaveCount(0);
  await expect(days(page).nth(1)).toBeVisible();
});

test.describe("on a device that names no country", () => {
  test.use({ locale: "es-419" });

  test("the timeline asks for one instead of showing films", async ({ page }) => {
    await page.goto("/soon");

    await expect(page.getByTestId("soon-screen").getByTestId("suggested-country")).toBeVisible();
    await expect(timeline(page)).toHaveCount(0);
  });
});
