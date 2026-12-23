import { expect, type Locator, type Page, test } from "@playwright/test";

// The country where only the invented films have a release. The screens are higher than the window.
test.use({ locale: "pt-BR", viewport: { width: 390, height: 500 } });

const screens = [
  {
    name: "the watchlist",
    url: "/",
    testID: "watchlist-screen",
    lowest: "open-settings",
    start: "welcome-title",
    end: "watchlist-sign-in",
  },
  {
    name: "Discover",
    url: "/discover",
    testID: "discover-screen",
    lowest: "search-film",
    start: "open-anticipated",
    end: "genres",
  },
];

async function measure(locator: Locator) {
  return locator.evaluate((element) => {
    const { left, right, top, bottom, height } = element.getBoundingClientRect();
    return { left, right, top, bottom, height };
  });
}

// What can be seen from the upper edge of the window to the lower edge of the last thing in the bar.
async function pictureOfBar(page: Page, lowest: string) {
  const { bottom } = await measure(page.getByTestId(lowest));
  const image = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: bottom } });
  return image.toString("base64");
}

for (const { name, url, testID, lowest, start, end } of screens) {
  test(`the title and the settings of ${name} stay in place while the content is scrolled`, async ({
    page,
  }) => {
    await page.goto(url);
    await expect(page.getByTestId(/^film-\d+$/).first()).toBeVisible();
    await expect(page.getByTestId(end)).toBeVisible();
    await expect(page.getByTestId(start)).toBeInViewport({ ratio: 1 });
    const atStart = await pictureOfBar(page, lowest);

    await page.mouse.move(195, 300);
    await page.mouse.wheel(0, 400);

    await expect(page.getByTestId(start)).not.toBeInViewport();
    expect(await pictureOfBar(page, lowest)).toBe(atStart);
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

test("a search on Discover starts from anywhere and shows what it finds from the top", async ({
  page,
}) => {
  await page.goto("/discover");
  await expect(page.getByTestId("genres")).toBeVisible();
  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, 2_000);
  await expect(page.getByTestId("open-anticipated")).not.toBeInViewport();
  const search = page.getByTestId("search-film");
  await expect(search).toBeInViewport({ ratio: 1 });

  await search.fill("lighthouse");

  const found = page
    .getByTestId("discover-screen")
    .getByTestId(/^film-\d+$/)
    .first();
  await expect(found).toBeInViewport();
  expect((await measure(found)).top).toBeGreaterThanOrEqual((await measure(search)).bottom);

  await page.getByTestId("search-film-clear").click();
  await expect(page.getByTestId("open-anticipated")).toBeInViewport({ ratio: 1 });
});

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
