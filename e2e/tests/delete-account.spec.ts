import { expect, test } from "@playwright/test";
import { createDatabase, eq, user } from "@popcue/db";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

test("an account is deleted only after a confirmation, and then the user is signed out", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  const countAccounts = () => db.$count(user, eq(user.id, userId));
  await page.goto("/");
  await page.getByTestId("open-settings").click();

  await page.getByTestId("delete-account").click();
  await page.getByTestId("cancel-delete-account").click();
  await expect(page.getByTestId("delete-account-question")).toHaveCount(0);
  await page.getByTestId("delete-account").click();
  await expect(page.getByTestId("delete-account-question")).toBeVisible();
  expect(await countAccounts()).toBe(1);

  await page.getByTestId("confirm-delete-account").click();
  await expect(page.getByTestId("account-deleted")).toBeVisible();
  await expect(page.getByTestId("signed-in-account")).toHaveCount(0);
  expect(await countAccounts()).toBe(0);
  expect(await context.cookies()).toEqual([]);

  await page.goBack();
  await expect(page.getByTestId("watchlist-signed-out")).toBeVisible();
});
