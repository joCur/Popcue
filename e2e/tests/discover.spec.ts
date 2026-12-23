import { expect, type Locator, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import {
  firstUpcomingFilm,
  horror,
  lastUpcomingFilm,
  recentFilm,
  upcomingFilms,
} from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

// The country where only the invented films have a release.
test.use({ locale: "pt-BR" });

const section = (page: Page, name: string) => page.getByTestId(`section-${name}`);
const wholeList = (page: Page) => page.getByTestId("film-list-screen");

async function readFilms(list: Locator): Promise<number[]> {
  return list
    .getByTestId(/^film-\d+$/)
    .evaluateAll((cards) =>
      cards.map((card) => Number(card.getAttribute("data-testid")?.replace("film-", ""))),
    );
}

test("Discover suggests films without a search and an account", async ({ page }) => {
  await page.goto("/discover");

  await expect(page.getByTestId("genres")).toBeVisible();
  const last = lastUpcomingFilm;
  const first = firstUpcomingFilm;
  const readFirstFilms = async (name: string) => (await readFilms(section(page, name))).slice(0, 3);
  expect(await readFirstFilms("anticipated")).toEqual([last, last - 1, last - 2]);
  expect(await readFilms(section(page, "recent"))).toEqual([recentFilm]);
  // They start on the same day.
  expect(await readFirstFilms("upcoming")).toEqual([first + 3, first + 2, first + 1]);
  expect(await readFirstFilms("trending")).toEqual([last, last - 1, last - 2]);

  await page.getByTestId("search-film").fill("lighthouse");
  await expect(page.getByTestId("suggestions")).toHaveCount(0);
});

test("a section goes on sideways without moving the page", async ({ page }) => {
  await page.goto("/discover");
  await expect(page.getByTestId("genres")).toBeVisible();
  const films = section(page, "anticipated").getByTestId(/^film-\d+$/);
  await expect(films).toHaveCount(10);
  await expect(films.last()).not.toBeInViewport();

  await films.last().scrollIntoViewIfNeeded();

  await expect(films.last()).toBeInViewport({ ratio: 1 });
  await expect(films.first()).not.toBeInViewport();
  await expect(page.getByTestId("search-film")).toBeInViewport({ ratio: 1 });
});

test("a list goes on while somebody scrolls, up to its last film", async ({ page }) => {
  await page.goto("/discover");
  await page.getByTestId("open-upcoming").click();
  const cards = wholeList(page).getByTestId(/^film-\d+$/);
  const last = wholeList(page).getByTestId(`film-${lastUpcomingFilm}`);
  await expect(wholeList(page).getByTestId(`film-${firstUpcomingFilm + 10}`)).toBeVisible();
  await expect(last).toHaveCount(0);

  await expect(async () => {
    await cards.last().scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ timeout: 200 });
  }).toPass();
});

test("a genre leads to its upcoming films", async ({ page }) => {
  await page.goto("/discover");
  await page.getByTestId(`genre-${horror}`).click();

  await expect(wholeList(page).getByTestId(/^film-\d+$/)).toHaveCount(upcomingFilms / 5);
  await expect(wholeList(page).getByTestId(`film-${firstUpcomingFilm}`)).toBeVisible();
  await expect(wholeList(page).getByTestId(`film-${lastUpcomingFilm}`)).toHaveCount(0);
});

test("a film is saved with one tap in a section and marked in the others", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto("/discover");
  const save = `film-${lastUpcomingFilm}-save`;
  await expect(section(page, "trending").getByTestId(save)).not.toBeChecked();

  await section(page, "anticipated").getByTestId(save).click();

  await expect(section(page, "anticipated").getByTestId(save)).toBeChecked();
  await expect(section(page, "trending").getByTestId(save)).toBeChecked();
  await page.getByTestId("tab-watchlist").click();
  await expect(page.getByTestId("watchlist").getByTestId(`film-${lastUpcomingFilm}`)).toBeVisible();
});

test("a list that could not go on says so and goes on after another try", async ({ page }) => {
  const isFollowing = (url: URL) =>
    url.pathname === "/api/films/upcoming" && url.searchParams.has("cursor");
  let failed = 0;
  await page.route(isFollowing, (route) => {
    failed += 1;
    return route.abort();
  });
  await page.goto("/films/upcoming");
  await expect(page.getByTestId("film-list-failed")).toBeVisible();
  await expect(wholeList(page).getByTestId(`film-${firstUpcomingFilm}`)).toBeVisible();
  expect(failed).toBe(1);

  await page.unroute(isFollowing);
  await page.getByTestId("retry-film-list").click();

  await expect(page.getByTestId("film-list-failed")).toHaveCount(0);
  await expect(wholeList(page).getByTestId(`film-${firstUpcomingFilm + 10}`)).toBeVisible();
});

test("suggestions that failed to load appear after another try", async ({ page }) => {
  await page.route("**/api/films/**", (route) => route.abort());
  await page.goto("/discover");
  await expect(page.getByTestId("suggestions-failed")).toBeVisible();

  await page.unroute("**/api/films/**");
  await page.getByTestId("retry-suggestions").click();

  await expect(section(page, "anticipated")).toBeVisible();
  await expect(page.getByTestId("suggestions-failed")).toHaveCount(0);
});

test.describe("on a device that names no country", () => {
  test.use({ locale: "es-419" });

  test("only the films that are trending everywhere are there", async ({ page }) => {
    await page.goto("/discover");

    await expect(section(page, "trending")).toBeVisible();
    await expect(section(page, "anticipated")).toHaveCount(0);
    await expect(section(page, "upcoming")).toHaveCount(0);
  });
});
