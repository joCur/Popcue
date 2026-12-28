import { expect, type Page, test } from "@playwright/test";
import { and, createDatabase, eq, watchlistEntry } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";
import { saveFilmsFor } from "../saved-films.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

const timeZone = "America/New_York";

test.use({ timezoneId: timeZone });

const watchlist = (page: Page) => page.getByTestId("watchlist");
const seenScreen = (page: Page) => page.getByTestId("seen-screen");

function waitForChange(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url().endsWith("/seen") && response.request().method() === "PATCH" && response.ok(),
  );
}

async function markAsSeen(userId: string, filmId: number, seenAt: Date) {
  await db
    .update(watchlistEntry)
    .set({ seenAt })
    .where(and(eq(watchlistEntry.userId, userId), eq(watchlistEntry.filmId, filmId)));
}

// The server knows the films of these tests, because their pages show them.
test("a seen film can be rated and get a note, which are on its card until they are taken back", async ({
  page,
  context,
  baseURL,
}) => {
  const note = "Quiet for two hours, and then that ending.";
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200025: { US: -3 } }, timeZone);
  await page.goto("/");
  await watchlist(page).getByTestId("film-9200025").click();
  await expect(page.getByTestId("mark-seen")).not.toBeChecked();
  await expect(page.getByTestId("film-opinion")).toHaveCount(0);

  await page.getByTestId("mark-seen").click();
  await page.getByTestId("rating-3").click();
  await page.getByTestId("rating-8").click();
  await expect(page.getByTestId("rating-8")).toBeChecked();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await page.getByTestId("film-note").fill(note);
  // Leaves before the pause after which a note is saved.
  await page.goBack();

  await page.getByTestId("open-seen").click();
  const card = seenScreen(page).getByTestId("film-9200025");
  await expect(card.getByTestId("film-9200025-rating")).toHaveText("8");
  await expect(card.getByTestId("film-9200025-note")).toHaveText(note);

  await page.reload();
  await card.click();
  await expect(page.getByTestId("rating-8")).toBeChecked();
  await expect(page.getByTestId("film-note")).toHaveValue(note);
  await page.getByTestId("rating-8").click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByTestId("film-note").fill("");
  await page.goBack();

  await expect(card).toBeVisible();
  await expect(card.getByTestId("film-9200025-rating")).toHaveCount(0);
  await expect(card.getByTestId("film-9200025-note")).toHaveCount(0);
});

test("a note is saved when its writer pauses, and can be sent again when that fails", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200026: { US: -3 } }, timeZone);
  await markAsSeen(userId, 9200026, new Date());
  await page.goto("/film/9200026");
  const note = page.getByTestId("film-note");

  const saved = waitForChange(page);
  await note.fill("Too long");
  await saved;
  await page.reload();
  await expect(note).toHaveValue("Too long");

  await page.route("**/api/watchlist/*/seen", (route) => route.abort());
  await note.fill("Too long, but beautiful");
  await expect(page.getByTestId("watchlist-change-failed")).toBeVisible();
  await expect(note).toHaveValue("Too long, but beautiful");
  await page.unroute("**/api/watchlist/*/seen");
  const savedAgain = waitForChange(page);
  await page.getByTestId("watchlist-change-failed-action").click();
  await savedAgain;
  await page.reload();
  await expect(note).toHaveValue("Too long, but beautiful");
});

test("seen films are grouped by year, and a film moves when its year is changed", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  const dayMs = 24 * 60 * 60 * 1000;
  await saveFilmsFor(
    db,
    userId,
    { 9200027: { US: -3 }, 9200028: { US: -3 }, 9200029: { US: -800 } },
    timeZone,
  );
  await markAsSeen(userId, 9200027, new Date());
  await markAsSeen(userId, 9200028, new Date());
  await markAsSeen(userId, 9200029, new Date(Date.now() - 731 * dayMs));
  await page.goto("/seen");
  const thisYear = await page.evaluate(() => new Date().getFullYear());
  const year = (value: number) => page.getByTestId(`seen-in-${value}`);
  const readYears = () =>
    page
      .getByTestId(/^seen-in-\d+$/)
      .evaluateAll((groups) => groups.map((group) => group.getAttribute("data-testid")));

  await expect(year(thisYear).getByTestId(/^film-\d+$/)).toHaveCount(2);
  await expect(page.getByTestId(`seen-in-${thisYear}-count`)).toContainText("2");
  expect(await readYears()).toEqual([`seen-in-${thisYear}`, `seen-in-${thisYear - 2}`]);

  await year(thisYear).getByTestId("film-9200028").click();
  await expect(page.getByTestId("seen-year")).toHaveText(String(thisYear));
  await expect(page.getByTestId("seen-year-later")).toBeDisabled();
  await page.getByTestId("seen-year-earlier").click();
  await expect(page.getByTestId("seen-year")).toHaveText(String(thisYear - 1));
  await expect(page.getByTestId("seen-year-later")).toBeEnabled();
  await page.goBack();

  await expect(year(thisYear - 1).getByTestId("film-9200028")).toBeVisible();
  await expect(year(thisYear).getByTestId(/^film-\d+$/)).toHaveCount(1);
  expect(await readYears()).toEqual(
    [thisYear, thisYear - 1, thisYear - 2].map((value) => `seen-in-${value}`),
  );
});
