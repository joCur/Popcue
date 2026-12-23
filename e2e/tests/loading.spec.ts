import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { fixChance } from "../fixed-chance.ts";
import { lastUpcomingFilm } from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

// The country where only the invented films have a release.
test.use({ locale: "pt-BR", viewport: { width: 390, height: 844 } });

const loading = (page: Page) => page.getByTestId("loading");
const usher = (page: Page) => page.getByTestId("usher");
const pieces = (page: Page) => loading(page).getByTestId(/^popcorn-\d+$/);

// Keeps the answers back until the returned function is called.
async function holdAnswers(page: Page, url: string) {
  let release = () => {};
  const isReleased = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await isReleased;
    await route.continue();
  });
  return release;
}

const screens: {
  name: string;
  url: string;
  answers: string;
  shown: string;
  isSignedIn?: boolean;
  search?: string;
}[] = [
  {
    name: "the watchlist",
    url: "/",
    answers: "**/api/watchlist?*",
    shown: "watchlist-empty",
    isSignedIn: true,
  },
  {
    name: "the suggestions",
    url: "/discover",
    answers: "**/api/films/**",
    shown: "section-anticipated",
  },
  {
    name: "a search",
    url: "/discover",
    answers: "**/api/films?*",
    shown: "no-film",
    search: "zzzz",
  },
  {
    name: "a whole list",
    url: "/films/anticipated",
    answers: "**/api/films/**",
    shown: `film-${lastUpcomingFilm}`,
  },
  {
    name: "the page of a film",
    url: `/film/${lastUpcomingFilm}`,
    answers: `**/api/films/${lastUpcomingFilm}?*`,
    shown: "film-title",
  },
  {
    name: "the list of countries",
    url: "/country",
    answers: "**/api/countries?*",
    shown: "country-DE",
  },
];

for (const { name, url, answers, shown, isSignedIn, search } of screens) {
  test(`the bucket throws popcorn until ${name} is there`, async ({ page, context, baseURL }) => {
    if (isSignedIn) {
      await signInToNewAccount(db, context, baseURL);
    }
    const release = await holdAnswers(page, answers);
    await page.goto(url);
    if (search) {
      await page.getByTestId("search-film").fill(search);
    }

    await expect(loading(page)).toBeVisible();
    await expect(pieces(page)).not.toHaveCount(0);
    release();
    await expect(page.getByTestId(shown).last()).toBeVisible();
    await expect(loading(page)).toHaveCount(0);
  });
}

test("a short wait shows no bucket", async ({ page }) => {
  const release = await holdAnswers(page, "**/api/films?*");
  await page.clock.install();
  await page.goto("/discover");
  await expect(page.getByTestId("section-anticipated")).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);

  const request = page.waitForRequest("**/api/films?*");
  await page.getByTestId("search-film").fill("zzzz");
  await page.clock.runFor(350);
  await request;
  await page.clock.runFor(400);
  await expect(loading(page)).toHaveCount(0);
  await page.clock.runFor(200);
  await expect(loading(page)).toBeVisible();
  release();
});

// The suggestions wait for the country of the account for as long as it takes.
async function waitForever(page: Page, context: BrowserContext, baseURL: string | undefined) {
  await signInToNewAccount(db, context, baseURL);
  await holdAnswers(page, "**/api/settings");
  await page.clock.install();
  await page.goto("/discover");
  await expect(loading(page)).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);
}

test("the popcorn piles up during a long wait, is swept away and piles up again", async ({
  page,
  context,
  baseURL,
}) => {
  await fixChance(page);
  await waitForever(page, context, baseURL);
  const readPlaces = () =>
    pieces(page).evaluateAll((all) =>
      all.map((piece) => {
        const { left, right, top, bottom } = piece.getBoundingClientRect();
        return { x: (left + right) / 2, y: (top + bottom) / 2 };
      }),
    );

  let heap: Awaited<ReturnType<typeof readPlaces>> = [];
  while (!(await usher(page).count())) {
    heap = await readPlaces();
    await page.clock.runFor(1_000);
  }
  expect(heap.length).toBeGreaterThan(40);
  // On the floor, a piece is at most 24 higher than another one, because it lies further back.
  const lowest = Math.max(...heap.map(({ y }) => y));
  expect(heap.filter(({ y }) => y < lowest - 24).length).toBeGreaterThan(5);
  for (const { x } of heap) {
    // Up to 15 from its middle there is popcorn, and around that the picture is transparent.
    expect(x).toBeGreaterThan(15);
    expect(x).toBeLessThan(375);
  }

  await expect(async () => {
    await page.clock.runFor(200);
    await expect(pieces(page)).toHaveCount(0, { timeout: 1 });
  }).toPass({ intervals: [1] });
  await expect(usher(page)).toHaveCount(0);
  await page.clock.runFor(3_000);
  expect(await pieces(page).count()).toBeGreaterThan(1);
});

test("a tap on the bucket throws a handful during a wait", async ({ page, context, baseURL }) => {
  await waitForever(page, context, baseURL);
  const count = await pieces(page).count();

  await loading(page).getByTestId("throw-popcorn").click();
  await page.clock.runFor(500);
  expect(await pieces(page).count()).toBeGreaterThanOrEqual(count + 5);
});

test("popcorn appears without flying for whoever reduced motion", async ({
  page,
  context,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await waitForever(page, context, baseURL);
  await page.clock.runFor(5_000);
  const readPlaces = () =>
    pieces(page).evaluateAll((all) =>
      all.map((piece) => {
        const { x, y } = piece.getBoundingClientRect();
        return `${piece.getAttribute("data-testid")}: ${x} ${y}`;
      }),
    );
  const before = await readPlaces();
  expect(before.length).toBeGreaterThan(2);

  await page.clock.runFor(200);
  expect(await readPlaces()).toEqual(expect.arrayContaining(before));
  await page.clock.runFor(100_000);
  const full = await readPlaces();
  expect(full.length).toBeGreaterThan(40);
  await page.clock.runFor(10_000);
  expect(await readPlaces()).toEqual(full);
});

test("a screen reader hears that something is loading, and nothing about popcorn", async ({
  page,
}) => {
  await holdAnswers(page, "**/api/films/**");
  await page.goto("/discover");

  await expect(loading(page)).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAccessibleName(/./);
  expect(await loading(page).ariaSnapshot()).toMatch(/^- progressbar "[^"]+"$/);
});
