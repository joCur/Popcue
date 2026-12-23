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
const usher = (page: Page) => page.getByTestId("usher");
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

// Sorted by piece, because their order on the page changes with what is nearer.
const readPlaces = (page: Page) =>
  pieces(page).evaluateAll((all) =>
    all
      .map((piece) => {
        const { left, right, top, bottom } = piece.getBoundingClientRect();
        const id = Number(piece.getAttribute("data-testid")?.replace("popcorn-", ""));
        return { id, x: (left + right) / 2, y: (top + bottom) / 2 };
      })
      .sort((a, b) => a.id - b.id),
  );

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

const scene = (page: Page) => page.getByTestId("popcorn-scene");
const throwHandful = (page: Page) => page.getByTestId("throw-popcorn").click();

const scenes: {
  name: string;
  url: string;
  isSignedIn?: boolean;
  search?: string;
}[] = [
  { name: "the start page", url: "/" },
  { name: "an empty watchlist", url: "/", isSignedIn: true },
  { name: "a search without a match", url: "/discover", search: "zzzz" },
];

for (const { name, url, isSignedIn, search } of scenes) {
  test(`every tap on the bucket throws a handful to both sides on ${name}`, async ({
    page,
    context,
    baseURL,
  }) => {
    if (isSignedIn) {
      await signInToNewAccount(db, context, baseURL);
    }
    await page.goto(url);
    if (search) {
      await page.getByTestId("search-film").fill(search);
    }
    await expect(pieces(page)).toHaveCount(1);
    await holdTime(page);

    for (const count of [6, 11, 16, 21]) {
      await throwHandful(page);
      await page.clock.runFor(2_500);
      await expect(pieces(page)).toHaveCount(count);
    }

    const { x, bottom } = await measure(page.getByTestId("throw-popcorn"));
    const places = await Promise.all((await pieces(page).all()).map(measure));
    expect(places.some((piece) => piece.x < x)).toBe(true);
    expect(places.some((piece) => piece.x > x)).toBe(true);
    expect(new Set(places.map((piece) => `${piece.x} ${piece.y}`)).size).toBe(places.length);
    for (const piece of places) {
      expect(piece.left).toBeGreaterThan(0);
      expect(piece.right).toBeLessThan(390);
      expect(piece.y).toBeLessThan(bottom + 25);
    }
  });
}

test("the bucket on the start page throws a piece now and then until a few lie there", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await expect(pieces(page)).toHaveCount(1);
  await page.clock.pauseAt(Date.now() + 60_000);

  await page.clock.runFor(10_000);
  const count = await pieces(page).count();
  expect(count).toBeGreaterThan(1);
  expect(count).toBeLessThan(5);
  await page.clock.runFor(50_000);
  await expect(pieces(page)).toHaveCount(6);
  await page.clock.runFor(30_000);
  await expect(pieces(page)).toHaveCount(6);
});

test("the bucket throws nothing while another tab is open", async ({ page }) => {
  await page.goto("/");
  await expect(pieces(page)).toHaveCount(1);
  await page.getByTestId("tab-discover").click();
  await expect(page.getByTestId("suggestions")).toBeVisible();
  const count = await pieces(page).count();
  await holdTime(page);

  await page.clock.runFor(30_000);
  await expect(pieces(page)).toHaveCount(count);
  await page.getByTestId("tab-watchlist").click();
  await page.clock.runFor(10_000);
  expect(await pieces(page).count()).toBeGreaterThan(count);
});

// Gives every run of a test the same throws.
async function fixChance(page: Page) {
  await page.addInitScript(() => {
    let state = 1;
    Math.random = () => {
      state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
      return state / 2 ** 32;
    };
  });
}

// Taps the bucket until there is no room left, and returns where the heap lies then.
async function fillFloor(page: Page) {
  let heap: Awaited<ReturnType<typeof readPlaces>> = [];
  while (heap.length < 50) {
    await throwHandful(page);
    await page.clock.runFor(2_500);
    heap = await readPlaces(page);
  }
  return heap;
}

test("an usher sweeps the heap off the screen once there is no room left", async ({
  page,
  context,
  baseURL,
}) => {
  await fixChance(page);
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/");
  await expect(pieces(page)).toHaveCount(1);
  await holdTime(page);

  const heap = await fillFloor(page);
  await expect(usher(page)).toHaveCount(0);
  await throwHandful(page);
  await waitFor(page, "usher");
  const heapStart = Math.min(...heap.map(({ x }) => x));

  let last = heap;
  while (await usher(page).count()) {
    const { x, right } = await measure(usher(page));
    const places = await readPlaces(page);
    if (right < heapStart - 20) {
      expect(places).toEqual(heap);
    }
    // Nothing stays behind that can still be seen.
    for (const place of places.filter((one) => one.x < 390)) {
      expect(place.x).toBeGreaterThan(x);
    }
    await page.getByTestId("find-films").click({ trial: true });
    last = places.length > 0 ? places : last;
    await page.clock.runFor(100);
  }
  expect(Math.min(...last.map(({ x }) => x))).toBeGreaterThan(390);
  await expect(pieces(page)).toHaveCount(0);

  await throwHandful(page);
  await page.clock.runFor(2_500);
  await expect(pieces(page)).toHaveCount(5);
});

test("the usher stays near the bucket on a wide screen", async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await fixChance(page);
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/");
  await expect(pieces(page)).toHaveCount(1);
  await holdTime(page);

  await fillFloor(page);
  await throwHandful(page);
  await waitFor(page, "usher");
  const seen: number[] = [];
  while (await usher(page).count()) {
    const opacity = await usher(page).evaluate((element) =>
      Number(getComputedStyle(element).opacity),
    );
    const { x } = await measure(usher(page));
    if (opacity > 0) {
      seen.push(x);
    }
    if (opacity === 1) {
      expect(Math.abs(x - 800)).toBeLessThan(500);
    }
    await page.clock.runFor(100);
  }
  expect(Math.min(...seen)).toBeGreaterThan(200);
  expect(Math.max(...seen)).toBeLessThan(1400);
});

test("a full heap disappears without an usher for whoever reduced motion", async ({
  page,
  context,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fixChance(page);
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/");
  await expect(page.getByTestId("throw-popcorn")).toBeVisible();
  await holdTime(page);

  await fillFloor(page);
  await throwHandful(page);
  await page.clock.runFor(100);
  await expect(pieces(page)).toHaveCount(0);
  await expect(usher(page)).toHaveCount(0);
});

test("the bucket on the start page moves only when tapped for whoever reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(scene(page)).toBeVisible();
  await holdTime(page);
  await page.clock.runFor(10_000);
  await expect(pieces(page)).toHaveCount(0);

  await throwHandful(page);
  await page.clock.runFor(1_000);
  await expect(pieces(page)).toHaveCount(5);
  const places = await Promise.all((await pieces(page).all()).map(measure));
  await page.clock.runFor(1_000);
  expect(await Promise.all((await pieces(page).all()).map(measure))).toEqual(places);
});

test("the start page stays usable on a small screen while popcorn flies", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(pieces(page)).toHaveCount(1);

  await throwHandful(page);
  await page.getByTestId("confirm-country").click();
  await expect(page.getByTestId("confirm-country")).toHaveCount(0);
  await throwHandful(page);
  await page.getByTestId("watchlist-sign-in").click();
  await expect(page.getByTestId("sign-in-screen")).toBeVisible();
});

test("the bucket is skipped by the keyboard and by screen readers", async ({ page }) => {
  await page.goto("/");
  await expect(scene(page)).toBeVisible();

  await page.getByTestId("open-settings").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("confirm-country")).toBeFocused();
  expect(await scene(page).ariaSnapshot()).toBe("");
});
