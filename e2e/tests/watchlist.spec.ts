import { expect, type Page, test } from "@playwright/test";
import { createDatabase, eq, user, watchlistEntry } from "@popcue/db";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl, testUser } from "../playwright.config.ts";

const { english, french } = tmdbFilms;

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

// The screens of both tabs stay in the page, so a film can be there twice.
const discover = (page: Page) => page.getByTestId("discover-screen");
const watchlist = (page: Page) => page.getByTestId("watchlist-screen");

async function search(page: Page, query: string) {
  await page.goto("/discover");
  await page.getByTestId("search-film").fill(query);
}

async function signInAsTestUser(page: Page) {
  await page.getByTestId("development-email").fill(testUser.email);
  await page.getByTestId("development-password").fill(testUser.password);
  await page.getByTestId("development-submit").click();
}

async function emptyWatchlistOfTestUser() {
  const [found] = await db.select({ id: user.id }).from(user).where(eq(user.email, testUser.email));
  await db.delete(watchlistEntry).where(eq(watchlistEntry.userId, found?.id ?? ""));
}

test("a film is saved with one tap in the search and marked everywhere", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await search(page, "lantern");
  const saveButton = discover(page).getByTestId(`film-${french.id}-save`);
  await expect(saveButton).not.toBeChecked();

  await saveButton.click();
  await expect(saveButton).toBeChecked();
  await expect(page).toHaveURL("/discover");

  await page.getByTestId("tab-watchlist").click();
  const saved = watchlist(page).getByTestId(`film-${french.id}`);
  await expect(saved).toHaveCount(1);

  await saved.click();
  await expect(page.getByTestId("save-film")).toBeChecked();
});

test("a film is saved on its page and stays saved", async ({ page, context, baseURL }) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto(`/film/${french.id}`);
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("save-film")).toBeChecked();
  await expect(page).toHaveURL(`/film/${french.id}`);

  await search(page, "lantern");
  await expect(discover(page).getByTestId(`film-${french.id}-save`)).toBeChecked();
});

test("whoever is signed out signs in first, and the film is saved afterwards", async ({ page }) => {
  await emptyWatchlistOfTestUser();
  await search(page, "lighthouse");
  const saveButton = discover(page).getByTestId(`film-${english.id}-save`);
  await saveButton.click();
  await signInAsTestUser(page);

  await expect(page.getByTestId("sign-in-screen")).toHaveCount(0);
  await expect(page).toHaveURL("/discover");
  await expect(page.getByTestId("search-film")).toHaveValue("lighthouse");
  await expect(saveButton).toBeChecked();
  await page.goto("/");
  await expect(watchlist(page).getByTestId(`film-${english.id}`)).toBeVisible();
});

test("nothing is saved when the sign-in is cancelled, also not by a later one", async ({
  page,
}) => {
  await emptyWatchlistOfTestUser();
  await search(page, "lighthouse");
  const saveButton = discover(page).getByTestId(`film-${english.id}-save`);
  await saveButton.click();
  await expect(page.getByTestId("development-sign-in")).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("sign-in-screen")).toHaveCount(0);
  await expect(saveButton).not.toBeChecked();

  await page.getByTestId("tab-watchlist").click();
  await page.getByTestId("watchlist-sign-in").click();
  await signInAsTestUser(page);

  await expect(page.getByTestId("watchlist-empty")).toBeVisible();
});

test("a removed film disappears from the watchlist and comes back when that is undone", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto(`/film/${english.id}`);
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("save-film")).toBeChecked();
  await page.goto("/");
  const saved = watchlist(page).getByTestId(`film-${english.id}`);

  await saved.click();
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("save-film")).not.toBeChecked();
  await page.goBack();
  await expect(saved).toHaveCount(0);
  await expect(page.getByTestId("film-removed")).toContainText(english.title);

  await page.getByTestId("film-removed-action").click();
  await expect(saved).toBeVisible();
  await expect(page.getByTestId("film-removed")).toHaveCount(0);
});

// On iOS the page grows out of the card, and removing the card before the page is closed makes the
// notice invisible.
test("a removed film can be brought back on its page, and its card stays until the page is closed", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await page.goto(`/film/${english.id}`);
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("save-film")).toBeChecked();
  await page.goto("/");
  const card = page.getByTestId("watchlist").getByTestId(`film-${english.id}`);

  await card.click();
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("film-removed")).toBeVisible();
  await page.getByTestId("film-removed-action").click();
  await expect(page.getByTestId("save-film")).toBeChecked();

  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("film-removed")).toBeVisible();
  await expect(card).toHaveCount(1);
  await page.goBack();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("watchlist-empty")).toBeVisible();
});

test("a film that could not be saved is not marked, and saving it can be repeated", async ({
  page,
  context,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await page.route(`**/api/watchlist/${english.id}`, (route) => route.abort());
  await page.goto(`/film/${english.id}`);
  await page.getByTestId("save-film").click();
  await expect(page.getByTestId("watchlist-change-failed")).toBeVisible();
  await expect(page.getByTestId("save-film")).not.toBeChecked();

  await page.unroute(`**/api/watchlist/${english.id}`);
  await page.getByTestId("watchlist-change-failed-action").click();

  await expect(page.getByTestId("save-film")).toBeChecked();
  await expect(page.getByTestId("watchlist-change-failed")).toHaveCount(0);
});
