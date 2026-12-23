import { expect, type Locator, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { lastUpcomingFilm } from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl, testUser } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

// The country where only the invented films have a release.
test.use({ locale: "pt-BR", viewport: { width: 390, height: 844 } });

const pieces = (page: Page) => page.getByTestId(/^popcorn-\d+$/);
const bucket = (page: Page) => page.getByTestId("popcorn-bucket");
const saveButton = (page: Page, film = lastUpcomingFilm) =>
  page.getByTestId("section-anticipated").getByTestId(`film-${film}-save`);

async function measure(element: Locator) {
  const box = await element.boundingBox();
  if (!box) {
    throw new Error("The element is not on the page");
  }
  const { x, y, width, height } = box;
  return {
    left: x,
    right: x + width,
    top: y,
    bottom: y + height,
    x: x + width / 2,
    y: y + height / 2,
  };
}

// Lets a test decide how much time passes, so that it can look at a piece in flight.
async function holdTime(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
}

// The app shows a change only once some time has passed.
async function waitFor(page: Page, testID: string) {
  await expect(async () => {
    await page.clock.runFor(10);
    await expect(page.getByTestId(testID)).toBeVisible({ timeout: 20 });
  }).toPass({ intervals: [20] });
}

test.describe("signed in", () => {
  test.beforeEach(async ({ page, context, baseURL }) => {
    await signInToNewAccount(db, context, baseURL);
    await page.goto("/discover");
    await expect(saveButton(page)).toBeVisible();
  });

  test("popcorn flies in for a saved film and falls into the bucket from above", async ({
    page,
  }) => {
    await holdTime(page);
    await saveButton(page).click();
    await waitFor(page, "film-saved");
    await expect(saveButton(page)).toBeChecked();
    await page.clock.runFor(100);
    const start = await measure(pieces(page));
    expect(start.x).toBeGreaterThan(330);

    await page.clock.runFor(200);
    const { x, y, top } = await measure(bucket(page));
    const isInTheWay = await page.evaluate(
      (point) =>
        document.elementFromPoint(point.x, point.y)?.closest("[data-testid^=popcorn]") !== null,
      { x, y },
    );
    expect(isInTheWay).toBe(false);

    let last = start;
    let isFalling = false;
    for (; (await pieces(page).count()) > 0; await page.clock.runFor(30)) {
      const piece = await measure(pieces(page));
      expect(piece.y).toBeLessThan(top);
      isFalling = piece.y > last.y;
      last = piece;
    }
    expect(isFalling).toBe(true);
    expect(Math.abs(last.x - x)).toBeLessThan(25);

    await expect(bucket(page)).toBeVisible();
    await page.clock.runFor(3_000);
    await expect(page.getByTestId("film-saved")).toHaveCount(0);
    await expect(bucket(page)).toHaveCount(0);
  });

  test("the bucket stays where it is while more films are saved", async ({ page }) => {
    await holdTime(page);
    await saveButton(page).click();
    await waitFor(page, "film-saved");
    await page.clock.runFor(2_000);
    const before = await measure(bucket(page));

    await saveButton(page, lastUpcomingFilm - 1).click();
    await page.clock.runFor(100);
    await expect(pieces(page)).toHaveCount(1);

    expect((await measure(bucket(page))).bottom).toBeCloseTo(before.bottom, 0);
    // The time of the first notice would be over.
    await page.clock.runFor(1_500);
    await expect(page.getByTestId("film-saved")).toBeVisible();
  });

  test("a removed film throws popcorn onto the notice, and undoing takes it back", async ({
    page,
  }) => {
    await saveButton(page).click();
    await expect(page.getByTestId("film-saved")).toBeVisible();
    await expect(page.getByTestId("film-saved")).toHaveCount(0);
    await saveButton(page).click();

    await expect(page.getByTestId("film-removed")).toBeVisible();
    await expect(pieces(page)).toHaveCount(1);
    await expect(async () => {
      const piece = await measure(pieces(page));
      const notice = await measure(page.getByTestId("film-removed"));
      const { right } = await measure(bucket(page));
      expect(Math.abs(piece.y - notice.top)).toBeLessThan(20);
      expect(piece.x).toBeGreaterThan(right - 15);
      expect(piece.right).toBeLessThan(notice.right);
      await page.waitForTimeout(100);
      expect(await measure(pieces(page))).toEqual(piece);
    }).toPass();

    await page.getByTestId("film-removed-action").click();
    await expect(page.getByTestId("film-saved")).toBeVisible();
    await expect(pieces(page)).toHaveCount(0);
    await expect(bucket(page)).toBeVisible();
  });

  test("a film that could not be saved leaves no bucket behind", async ({ page }) => {
    await page.route(`**/api/watchlist/${lastUpcomingFilm}`, (route) => route.abort());
    await saveButton(page).click();

    await expect(page.getByTestId("watchlist-change-failed")).toBeVisible();
    await expect(bucket(page)).toHaveCount(0);
    await expect(pieces(page)).toHaveCount(0);
  });

  test("nothing moves for whoever reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(saveButton(page)).toBeVisible();
    await holdTime(page);

    await saveButton(page).click();
    await waitFor(page, "film-saved");
    await page.clock.runFor(50);
    const start = await measure(bucket(page));
    await expect(pieces(page)).toHaveCount(0);
    await page.clock.runFor(500);
    expect(await measure(bucket(page))).toEqual(start);

    await saveButton(page).click();
    await waitFor(page, "film-removed");
    await page.clock.runFor(400);
    const piece = await measure(pieces(page));
    await page.clock.runFor(200);
    expect(await measure(pieces(page))).toEqual(piece);
  });
});

test("popcorn falls into the bucket when a film was saved by signing in", async ({ page }) => {
  await page.goto("/discover");
  await saveButton(page).click();
  await page.getByTestId("development-email").fill(testUser.email);
  await page.getByTestId("development-password").fill(testUser.password);
  await page.getByTestId("development-submit").click();

  await expect(page).toHaveURL("/discover");
  await expect(page.getByTestId("film-saved")).toBeVisible();
  await expect(pieces(page)).toHaveCount(1);
  await expect(pieces(page)).toHaveCount(0);
  await expect(bucket(page)).toBeVisible();
});
