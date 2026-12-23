import { expect, type Locator, test } from "@playwright/test";
import rootManifest from "../../package.json" with { type: "json" };

// The screen of the other tab stays in the page behind the current one, where Playwright counts it as
// visible. A click reaches only the screen in front.
async function expectInFront(screen: Locator) {
  await screen.click({ trial: true });
}

test("the tabs switch between the watchlist, the timeline and discover", async ({ page }) => {
  await page.goto("/");
  await expectInFront(page.getByTestId("watchlist-screen"));
  await expect(page.getByTestId(/^tab-/)).toHaveCount(3);

  await page.getByTestId("tab-soon").click();
  await expectInFront(page.getByTestId("soon-screen"));

  await page.getByTestId("tab-discover").click();
  await expectInFront(page.getByTestId("discover-screen"));

  await page.getByTestId("tab-watchlist").click();
  await expectInFront(page.getByTestId("watchlist-screen"));
});

for (const { locale, language } of [
  { locale: "de-DE", language: "de" },
  { locale: "de-AT", language: "de" },
  { locale: "en-GB", language: "en" },
  { locale: "fr-FR", language: "en" },
]) {
  test.describe(`on a device set to ${locale}`, () => {
    test.use({ locale });

    test(`the app speaks ${language}`, async ({ page }) => {
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("lang", language);
    });
  });
}

// Brightness of the surface an element is on, from 0 for black to 255 for white.
function measureBrightness(element: Locator): Promise<number> {
  return element.evaluate((start) => {
    for (let current: Element | null = start; current; current = current.parentElement) {
      const color = getComputedStyle(current).backgroundColor;
      const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1);
      if (channels) {
        return Math.max(...channels.map(Number));
      }
    }
    throw new Error("No surface with an opaque colour");
  });
}

test("the appearance follows the device between light and dark", async ({ page }) => {
  const surfaces = [page.getByTestId("watchlist-screen"), page.getByRole("tablist")];

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  for (const surface of surfaces) {
    expect(await measureBrightness(surface)).toBeLessThan(64);
  }

  await page.emulateMedia({ colorScheme: "light" });
  for (const surface of surfaces) {
    await expect.poll(() => measureBrightness(surface)).toBeGreaterThan(192);
  }
});

test("a notice shows while the API is unreachable and goes away once it answers", async ({
  page,
}) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByTestId("connection-notice")).toBeVisible();

  await page.unroute("**/api/**");
  await expect(page.getByTestId("connection-notice")).toBeHidden({ timeout: 15_000 });
});

test("the settings state the released version", async ({ page }) => {
  await page.goto("/settings");

  await expect(page.getByTestId("app-version")).toContainText(rootManifest.version);
});
