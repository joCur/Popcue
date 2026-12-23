import { expect, test } from "@playwright/test";
import { tmdbFilms } from "@popcue/movies/fixtures";

const { english, french, withoutPoster } = tmdbFilms;

test.beforeEach(async ({ page }) => {
  await page.route("https://image.tmdb.org/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="3"/>',
    }),
  );
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><p>A trailer</p>" }),
  );
});

test("a film from the search opens on a page of its own with its details", async ({ page }) => {
  await page.goto("/discover");
  await page.getByTestId("search-film").fill("lighthouse");
  await page.getByTestId(`film-${english.id}`).click();
  await page.getByTestId(`film-${english.id}-link`).click();

  await expect(page).toHaveURL(`/film/${english.id}`);
  await expect(page.getByTestId("film-title")).toHaveText(english.title);
  await expect(page.getByTestId("film-poster")).toBeVisible();
  await expect(page.getByTestId("film-release-date")).toContainText("2027");
  await expect(page.getByTestId("film-facts")).toContainText(String(english.runtime));
  await expect(page.getByTestId("film-description")).toHaveText(english.overview);
});

test("a film without a date in the country says so", async ({ page }) => {
  // Its only release is in France, and the device is an American one.
  await page.goto(`/film/${french.id}`);

  const releaseDate = page.getByTestId("film-release-date");
  await expect(releaseDate).toHaveText(/\S/);
  await expect(releaseDate).not.toHaveText(/\d/);
});

test("the trailer plays in the app and leads back to the film", async ({ page }) => {
  await page.goto(`/film/${english.id}`);
  await page.getByTestId("play-trailer").click();

  const trailer = page.getByTestId("trailer");
  await expect(trailer.contentFrame().getByText("A trailer")).toBeVisible();
  await expect(trailer).toHaveAttribute("src", /\/embed\/inventedV05\?/);

  await page.getByTestId("close-trailer").click();
  await expect(trailer).toHaveCount(0);
  await expect(page.getByTestId("film-title")).toBeVisible();
});

test("a film without a poster, a runtime and a trailer leaves them out", async ({ page }) => {
  await page.goto(`/film/${withoutPoster.id}`);

  await expect(page.getByTestId("film-facts")).toBeVisible();
  await expect(page.getByTestId("film-facts")).not.toHaveText(/\d/);
  await expect(page.getByTestId("film-poster")).toHaveCount(0);
  await expect(page.getByTestId("play-trailer")).toHaveCount(0);
});
