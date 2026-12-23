import { expect, type Locator, type Page, test } from "@playwright/test";

// The country where only the invented films have a release. The screens are higher than the window.
test.use({ locale: "pt-BR", viewport: { width: 390, height: 500 } });

const screens = [
  {
    name: "the watchlist",
    url: "/",
    testID: "watchlist-screen",
    start: "welcome-title",
    end: "watchlist-sign-in",
  },
  {
    name: "Discover",
    url: "/discover",
    testID: "discover-screen",
    start: "search-film",
    end: "genres",
  },
];

async function measure(locator: Locator) {
  return locator.evaluate((element) => {
    const { left, right, top, bottom, height } = element.getBoundingClientRect();
    return { left, right, top, bottom, height };
  });
}

// What can be seen from the upper edge of the window to the lower edge of the settings button.
async function pictureOfBar(page: Page) {
  const { bottom } = await measure(page.getByTestId("open-settings"));
  const image = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: bottom } });
  return image.toString("base64");
}

for (const { name, url, testID, start, end } of screens) {
  test(`the title and the settings of ${name} stay in place while the content is scrolled`, async ({
    page,
  }) => {
    await page.goto(url);
    await expect(page.getByTestId(/^film-\d+$/).first()).toBeVisible();
    await expect(page.getByTestId(end)).toBeVisible();
    await expect(page.getByTestId(start)).toBeInViewport({ ratio: 1 });
    const atStart = await pictureOfBar(page);

    await page.mouse.move(195, 300);
    await page.mouse.wheel(0, 400);

    await expect(page.getByTestId(start)).not.toBeInViewport();
    expect(await pictureOfBar(page)).toBe(atStart);
    await page.getByTestId("open-settings").click();
    await expect(page.getByTestId("settings-screen")).toBeVisible();
  });

  test(`the title of ${name} stays next to the settings with a large text size`, async ({
    page,
  }) => {
    await page.goto(url);
    const title = page.getByTestId(`${testID}-title`);
    await expect(title).toBeVisible();
    const { height } = await measure(title);

    // Browsers scale rem with the text size.
    await page.addStyleTag({ content: "html { font-size: 32px }" });

    const large = await measure(title);
    expect(large.height).toBeCloseTo(2 * height, 0);
    expect(large.right).toBeLessThanOrEqual(
      (await measure(page.getByTestId("open-settings"))).left,
    );
  });
}

test("whoever is signed out sees the name of the app and below it what it is for", async ({
  page,
}) => {
  await page.goto("/");

  const name = page.getByTestId("watchlist-screen-title");
  await expect(name).toHaveText("Popcue");
  const heading = page.getByTestId("welcome-title");
  await expect(heading).toBeVisible();
  const space = (await measure(heading)).top - (await measure(name)).bottom;
  expect(space).toBeGreaterThan(0);
  expect(space).toBeLessThan(40);
});
