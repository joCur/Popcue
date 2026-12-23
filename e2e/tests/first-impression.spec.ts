import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { lastUpcomingFilm } from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

// The country where only the invented films have a release.
test.use({ locale: "pt-BR", viewport: { width: 390, height: 844 } });

test("whoever is signed out finds films to save and the way to the sign-in", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByTestId("watchlist-signed-out")).toBeVisible();
  await expect(
    page.getByTestId("welcome-films").getByTestId(`film-${lastUpcomingFilm}`),
  ).toBeVisible();
  await page.getByTestId("watchlist-sign-in").click();
  await expect(page.getByTestId("sign-in-screen")).toBeVisible();
  await expect(page.getByTestId("film-to-save")).toHaveCount(0);
});

test("the sign-in shows the film that somebody wants to save, also when opened again", async ({
  page,
}) => {
  await page.goto("/");
  const film = page.getByTestId("welcome-films").getByTestId(`film-${lastUpcomingFilm}`);
  const title = (await film.getAttribute("aria-label"))?.split(",")[0] ?? "";

  await page.getByTestId("welcome-films").getByTestId(`film-${lastUpcomingFilm}-save`).click();

  await expect(page.getByTestId("film-to-save")).toContainText(title);
  await expect(page.getByTestId("film-to-save-days")).toHaveText(/^\d+$/);
  await page.reload();
  await expect(page.getByTestId("film-to-save")).toContainText(title);
});

const failFilms = (page: Page) => page.route("**/api/films**", (route) => route.abort());

const screens: {
  name: string;
  shown: string;
  url: string;
  isSignedIn?: boolean;
  prepare?: (page: Page) => Promise<unknown>;
  search?: string;
}[] = [
  { name: "the sign-in", shown: "sign-in", url: "/sign-in" },
  { name: "an empty watchlist", shown: "watchlist-empty", url: "/", isSignedIn: true },
  { name: "a search without a match", shown: "no-film", url: "/discover", search: "zzzz" },
  {
    name: "a failed search",
    shown: "search-failed",
    url: "/discover",
    search: "lighthouse",
    prepare: failFilms,
  },
  {
    name: "suggestions that failed to load",
    shown: "suggestions-failed",
    url: "/discover",
    prepare: failFilms,
  },
  { name: "an empty list", shown: "no-films", url: "/films/anticipated?genre=37" },
  {
    name: "a list that failed to load",
    shown: "film-list-failed",
    url: "/films/anticipated",
    prepare: failFilms,
  },
  {
    name: "a timeline that failed to load",
    shown: "timeline-failed",
    url: "/soon",
    prepare: failFilms,
  },
  {
    name: "a film that failed to load",
    shown: "film-failed",
    url: `/film/${lastUpcomingFilm}`,
    prepare: failFilms,
  },
  {
    name: "a watchlist that failed to load",
    shown: "watchlist-failed",
    url: "/",
    isSignedIn: true,
    prepare: (page) => page.route("**/api/watchlist?*", (route) => route.abort()),
  },
];

// Measures how much space is free around the group in the part of the screen that belongs to it.
async function measureSpace(page: Page, testID: string) {
  return page.getByTestId(testID).evaluate((group) => {
    const inner = group.getBoundingClientRect();
    const space = group.parentElement?.getBoundingClientRect();
    if (!space) {
      throw new Error("The group is not on the page");
    }
    return {
      above: inner.top - space.top,
      below: space.bottom - inner.bottom,
      left: inner.left,
      right: window.innerWidth - inner.right,
      width: inner.width,
      unusedBelow: window.innerHeight - space.bottom,
    };
  });
}

for (const { name, shown, url, isSignedIn, prepare, search } of screens) {
  test(`${name} is in the middle of the screen`, async ({ page, context, baseURL }) => {
    if (isSignedIn) {
      await signInToNewAccount(db, context, baseURL);
    }
    await prepare?.(page);
    await page.goto(url);
    if (search) {
      await page.getByTestId("search-film").fill(search);
    }
    await expect(page.getByTestId(shown)).toBeVisible();

    const { above, below, left, right, unusedBelow } = await measureSpace(page, shown);
    expect(Math.abs(above - below)).toBeLessThan(2);
    expect(Math.abs(left - right)).toBeLessThan(2);
    // Up to the tab bar and the usual distance to it.
    expect(unusedBelow).toBeLessThan(100);

    await page.setViewportSize({ width: 1200, height: 844 });
    const wide = await measureSpace(page, shown);
    expect(wide.width).toBeLessThan(400);
    expect(Math.abs(wide.left - wide.right)).toBeLessThan(2);
  });
}

test("a group that is higher than the screen can be scrolled from its start to its end", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/");
  await page.getByTestId("welcome-films").getByTestId(`film-${lastUpcomingFilm}-save`).click();
  await expect(page.getByTestId("development-sign-in")).toBeVisible();
  // Browsers scale rem with the text size.
  await page.addStyleTag({ content: "html { font-size: 32px }" });

  await expect(page.getByTestId("film-to-save")).toBeInViewport();
  await page.getByTestId("development-submit").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("development-submit")).toBeInViewport({ ratio: 1 });
  await page.getByTestId("film-to-save-days").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("film-to-save-days")).toBeInViewport({ ratio: 1 });
});
