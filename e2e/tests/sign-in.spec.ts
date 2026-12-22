import { expect, test } from "@playwright/test";
import { publishedServerUrl, testUser } from "../playwright.config.ts";

test("the test user signs in, stays signed in and leaves nothing behind when signing out", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByTestId("watchlist-sign-in").click();
  await page.getByTestId("development-email").fill(testUser.email);
  await page.getByTestId("development-password").fill(testUser.password);
  await page.getByTestId("development-submit").click();
  await expect(page.getByTestId("watchlist")).toBeVisible();

  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(reopened.getByTestId("watchlist")).toBeVisible();
  await reopened.getByTestId("open-settings").click();
  await expect(reopened.getByTestId("signed-in-account")).toContainText(testUser.email);

  await reopened.getByTestId("sign-out").click();
  await expect(reopened.getByTestId("signed-in-account")).toHaveCount(0);
  await reopened.goBack();
  await expect(reopened.getByTestId("watchlist-signed-out")).toBeVisible();
  await expect(reopened.getByTestId("watchlist")).toHaveCount(0);
  expect(await reopened.content()).not.toContain(testUser.email);
  expect(JSON.stringify(await context.storageState())).not.toContain(testUser.email);
  expect(await context.cookies()).toEqual([]);
});

test("a published server offers no development sign-in", async ({ page }) => {
  await page.goto(`${publishedServerUrl}/sign-in`);

  await expect(page.getByTestId("sign-in-unavailable")).toBeVisible();
  await expect(page.getByTestId("development-sign-in")).toHaveCount(0);
});
