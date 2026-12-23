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

  await expect(page).toHaveURL(`/film/${english.id}`);
  await expect(page.getByTestId("film-title")).toHaveText(english.title);
  await expect(page.getByTestId("film-poster")).toBeVisible();
  await expect(page.getByTestId("film-release-date")).toContainText("2027");
  await expect(page.getByTestId("film-facts")).toContainText(String(english.runtime));
  await expect(page.getByTestId("film-description")).toHaveText(english.overview);
});

test("poster, number and release date share the same edges, all in the colour of the film", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Before the release, so that there is a number of days.
  await page.clock.setFixedTime(new Date("2027-01-10T12:00:00"));
  await page.goto(`/film/${english.id}`);
  const measure = async (testID: string) => {
    const box = await page.getByTestId(testID).boundingBox();
    if (!box) {
      throw new Error(`${testID} is not on the page`);
    }
    return { ...box, bottom: box.y + box.height };
  };
  await expect(page.getByTestId("film-days")).toHaveText("33");

  const [poster, days, release, title] = await Promise.all(
    ["film-poster", "film-days", "film-release-date", "film-title"].map(measure),
  );
  if (!poster || !days || !release || !title) {
    throw new Error("Not everything could be measured");
  }
  // A fifth of the line above the digits is empty.
  expect(Math.abs(days.y + days.height / 5 - poster.y)).toBeLessThan(2);
  expect(Math.abs(release.bottom - poster.bottom)).toBeLessThan(2);
  expect(release.x).toBe(days.x);
  expect(title.x).toBe(poster.x);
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

test.describe("the cast", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const [first, withoutPhoto, withoutRole, voice] = english.credits.cast;
  // The last one of those that the server names.
  const last = english.credits.cast.at(-2);
  if (!first || !withoutPhoto || !withoutRole || !voice || !last) {
    throw new Error("The film needs more actors");
  }

  test("stands in a row that goes on sideways, with photo, name and role", async ({ page }) => {
    await page.goto(`/film/${english.id}`);
    const firstActor = page.getByTestId(`actor-${first.id}`);
    const lastActor = page.getByTestId(`actor-${last.id}`);

    await firstActor.scrollIntoViewIfNeeded();
    await expect(firstActor).toContainText(first.name);
    await expect(page.getByTestId(`actor-${first.id}-role`)).toHaveText(first.character);
    await expect(page.getByTestId(`actor-${first.id}-photo`)).toBeVisible();
    await expect(lastActor).not.toBeInViewport();

    await firstActor.hover();
    await page.mouse.wheel(5000, 0);
    await expect(lastActor).toBeInViewport({ ratio: 1 });
    await expect(firstActor).not.toBeInViewport();
  });

  test("keeps the place of a missing photo and leaves out a missing role", async ({ page }) => {
    await page.goto(`/film/${english.id}`);
    const nameTop = async ({ name }: { name: string }) =>
      (await page.getByTestId("film-cast").getByText(name).boundingBox())?.y;

    await expect(page.getByTestId(`actor-${withoutPhoto.id}`)).toBeVisible();
    await expect(page.getByTestId(`actor-${withoutPhoto.id}-photo`)).toHaveCount(0);
    expect(await nameTop(withoutPhoto)).toBe(await nameTop(first));
    await expect(page.getByTestId(`actor-${withoutRole.id}`)).toHaveText(withoutRole.name);
  });

  test("is left out for a film without a known one", async ({ page }) => {
    await page.goto(`/film/${withoutPoster.id}`);

    await expect(page.getByTestId("film-description")).toBeVisible();
    await expect(page.getByTestId("film-cast")).toHaveCount(0);
  });

  test.describe("in German", () => {
    test.use({ locale: "de-DE" });

    test("says in the language of the app that somebody is only heard", async ({ page }) => {
      await page.goto(`/film/${english.id}`);

      const role = page.getByTestId(`actor-${voice.id}-role`);
      await expect(role).toHaveText(/^The Lighthouse \(.+\)$/);
      await expect(role).not.toContainText("voice");
    });
  });
});
