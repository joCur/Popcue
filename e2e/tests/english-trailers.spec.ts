import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { english } = tmdbFilms;
const germanTrailer = /\/embed\/inventedV04\?/;
const englishTrailer = /\/embed\/inventedV05\?/;

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

test.beforeEach(async ({ page }) => {
  await page.route("https://image.tmdb.org/**", (route) => route.abort());
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><p>A trailer</p>" }),
  );
});

async function expectTrailer(page: Page, address: RegExp) {
  await page.goto(`/film/${english.id}`);
  await page.getByTestId("play-trailer").click();
  await expect(page.getByTestId("trailer")).toHaveAttribute("src", address);
}

test.describe("on a German device", () => {
  test.use({ locale: "de-DE" });

  test("English trailers can be turned on and off without an account and leave the texts", async ({
    page,
  }) => {
    await expectTrailer(page, germanTrailer);
    const title = await page.getByTestId("film-title").textContent();

    await page.goto("/settings");
    await expect(page.getByRole("switch")).not.toBeChecked();
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toBeChecked();
    await expectTrailer(page, englishTrailer);
    await expect(page.getByTestId("film-title")).toHaveText(title ?? "");
    expect(title).not.toBe(english.title);

    await page.goto("/settings");
    await expect(page.getByRole("switch")).toBeChecked();
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).not.toBeChecked();
    await expectTrailer(page, germanTrailer);
  });

  test("English trailers can be turned on with an account", async ({ page, context, baseURL }) => {
    await signInToNewAccount(db, context, baseURL);
    await page.goto("/settings");
    await expect(page.getByTestId("signed-in-account")).toBeVisible();

    await page.getByRole("switch").click();

    await expect(page.getByRole("switch")).toBeChecked();
    await expectTrailer(page, englishTrailer);
  });
});

test("the settings offer no English trailers while the app is in English", async ({ page }) => {
  await page.goto("/settings");

  await expect(page.getByTestId("open-sign-in")).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
});
