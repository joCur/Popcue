import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

async function chooseCountry(page: Page, code: string) {
  await page.goto("/");
  await page.getByTestId("open-settings").click();
  await page.getByTestId("open-countries").click();
  await page.getByTestId(`country-${code}`).click();
  await expect(page.getByTestId("country-screen")).toHaveCount(0);
}

async function expectCountry(page: Page, code: string) {
  await page.goto("/country");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(page.getByTestId(`country-${code}`)).toBeChecked();
}

for (const { device, locale, country } of [
  { device: "names a country", locale: "en-AT", country: "AT" },
  { device: "names only a language", locale: "de", country: "DE" },
]) {
  test.describe(`on a device that ${device}`, () => {
    test.use({ locale });

    test(`the first start suggests ${country} until it is confirmed`, async ({ page }) => {
      await page.goto("/");
      await expect(page.getByTestId("country-notice")).toBeVisible();
      await expectCountry(page, country);

      await page.goto("/");
      await page.getByTestId("confirm-country").click();
      await expect(page.getByTestId("country-notice")).toHaveCount(0);
      await expectCountry(page, country);
      await page.goto("/");
      await expect(page.getByTestId("watchlist-signed-out")).toBeVisible();
      await expect(page.getByTestId("country-notice")).toHaveCount(0);
    });
  });
}

test.describe("on a device that names a part of the world", () => {
  test.use({ locale: "es-419" });

  test("the first start asks for the country and suggests none", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("confirm-country")).toHaveCount(0);

    await page.getByTestId("change-country").click();
    await page.getByTestId("country-BR").click();

    await expect(page.getByTestId("country-notice")).toHaveCount(0);
    await expectCountry(page, "BR");
  });
});

test.describe("on a German device", () => {
  test.use({ locale: "de-DE" });

  test("the search finds a country by a part of its name and without its umlaut", async ({
    page,
  }) => {
    await page.goto("/country");
    await page.getByTestId("search-country").fill("osterr");

    await expect(page.getByRole("radio")).toHaveCount(1);
    await expect(page.getByTestId("country-AT")).toBeVisible();
  });
});

test("the country chosen while signed out stays, also in a new account, and leaves the language", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await chooseCountry(page, "JP");
  await expectCountry(page, "JP");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await signInToNewAccount(db, context, baseURL);
  await expectCountry(page, "JP");

  const otherDevice = await browser.newContext({
    storageState: { cookies: await context.cookies(), origins: [] },
  });
  await expectCountry(await otherDevice.newPage(), "JP");
  await otherDevice.close();
});

test("the country saved in an account applies on every device that signs in to it", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await signInToNewAccount(db, context, baseURL);
  await chooseCountry(page, "FR");

  const otherDevice = await browser.newContext();
  const otherPage = await otherDevice.newPage();
  await chooseCountry(otherPage, "JP");
  await otherDevice.addCookies(await context.cookies());
  await expectCountry(otherPage, "FR");
  await otherDevice.close();

  await expectCountry(page, "FR");
});
