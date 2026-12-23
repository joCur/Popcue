import { expect, test } from "@playwright/test";

test.use({ locale: "de-DE" });

for (const { screen, address } of [
  { screen: "settings", address: "/settings" },
  { screen: "sign-in", address: "/sign-in" },
]) {
  test(`the ${screen} lead someone without an account to the privacy policy in the language of the app`, async ({
    page,
  }) => {
    await page.goto(address);

    const opened = page.waitForEvent("popup");
    await page.getByTestId("open-privacy").click();
    const policy = await opened;

    await expect(policy.getByRole("heading", { level: 1 })).toHaveText(
      "Datenschutzerklärung für Popcue",
    );
    await expect(policy.getByText("privacy@example.com")).toBeVisible();
    await policy.getByRole("link", { name: "English version" }).click();
    await expect(policy.getByRole("heading", { level: 1 })).toHaveText("Privacy policy for Popcue");
  });
}
