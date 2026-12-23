import { expect, type Locator, type Page, test } from "@playwright/test";
import { filmBandsUrl } from "../playwright.config.ts";

const posterUrl = "https://images.example/poster.svg";
const poster = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="3"/>';

const lighthouse = {
  testID: "lighthouse",
  title: "The Last Lighthouse of the Northern Islands",
  poster: { url: posterUrl, color: "#2f8f3a" },
  releaseDate: "2027-02-04",
  reminderDate: "2027-01-07",
  daysLeft: 44,
};
const lantern = {
  testID: "lantern",
  title: "The River Lantern",
  poster: { url: posterUrl, color: "#e9b44c" },
  releaseDate: "2027-04-07",
  daysLeft: 106,
};
const withoutDate = {
  testID: "without-date",
  title: "The River Lantern",
  poster: null,
  releaseDate: null,
};
const withoutPoster = { ...lantern, testID: "without-poster", poster: null };

test.use({ viewport: { width: 390, height: 844 } });

async function openFilmBands(page: Page, films: object[]) {
  await page.route(posterUrl, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: poster }),
  );
  await page.goto(`${filmBandsUrl}/?films=${encodeURIComponent(JSON.stringify(films))}`);
}

async function measure(element: Locator) {
  const box = await element.boundingBox();
  if (!box) {
    throw new Error("The element is not on the page");
  }
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

function surfaceColor(band: Locator): Promise<string> {
  return band.evaluate((element) => {
    for (let current: Element | null = element; current; current = current.parentElement) {
      const color = getComputedStyle(current).backgroundColor;
      if (color !== "rgba(0, 0, 0, 0)") {
        return color;
      }
    }
    throw new Error("The band has no colour");
  });
}

// Texts of a band that reach beyond its edges or into its poster.
function findCutTexts(band: Locator): Promise<string[]> {
  return band.evaluate((element) => {
    let clipping = element;
    while (clipping.parentElement && getComputedStyle(clipping).overflow !== "hidden") {
      clipping = clipping.parentElement;
    }
    const visible = clipping.getBoundingClientRect();
    const poster = element.querySelector("[data-testid$=-poster]")?.getBoundingClientRect();
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const cut: string[] = [];
    while (texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(texts.currentNode);
      // The height of a line includes empty space above and below the letters, so its element counts.
      const text = texts.currentNode.parentElement?.getBoundingClientRect() ?? visible;
      for (const line of range.getClientRects()) {
        const isInside =
          line.left >= visible.left &&
          line.right <= visible.right &&
          text.top >= visible.top &&
          text.bottom <= visible.bottom;
        const isOnPoster =
          poster &&
          line.right > poster.left &&
          line.left < poster.right &&
          line.bottom > poster.top &&
          line.top < poster.bottom;
        if (!isInside || isOnPoster) {
          cut.push(texts.currentNode.textContent ?? "");
        }
      }
    }
    return cut;
  });
}

test("a film is a band in the colour of its poster with the poster at the right edge", async ({
  page,
}) => {
  await openFilmBands(page, [lighthouse, lantern]);
  const bands = [page.getByTestId("lighthouse"), page.getByTestId("lantern")];

  for (const band of bands) {
    const { x, right } = await measure(band);
    expect(x).toBe(0);
    expect(right).toBe(390);
    expect((await measure(band.getByTestId(/-poster$/))).right).toBe(390);
  }
  const [green, yellow] = await Promise.all(bands.map(surfaceColor));
  expect(green).not.toBe(yellow);
});

test("a tap opens one band at a time, which then shows the whole poster", async ({ page }) => {
  await openFilmBands(page, [lighthouse, lantern]);
  const first = page.getByTestId("lighthouse");
  const second = page.getByTestId("lantern");

  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  const { width, height } = await measure(first.getByTestId("lighthouse-poster"));
  expect(width / height).toBeCloseTo(2 / 3);

  await second.click();
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(first).toHaveAttribute("aria-expanded", "false");
});

test("a film without a poster is a band in the neutral colours without a picture", async ({
  page,
}) => {
  await openFilmBands(page, [withoutPoster]);
  const band = page.getByTestId("without-poster");

  const channels = (await surfaceColor(band)).match(/\d+/g)?.map(Number) ?? [];
  expect(Math.max(...channels) - Math.min(...channels)).toBeLessThan(8);
  await expect(band.getByRole("img", { includeHidden: true })).toHaveCount(0);
  await expect(band.getByTestId("without-poster-poster")).toHaveCount(0);
});

for (const state of ["closed", "open"]) {
  test(`a band that is ${state} says so when the film has no date`, async ({ page }) => {
    await openFilmBands(page, [withoutDate]);
    const band = page.getByTestId("without-date");
    if (state === "open") {
      await band.click();
      await expect(band).toHaveAttribute("aria-expanded", "true");
    }

    await expect(band.getByTestId("without-date-date")).toHaveText(/\S/);
    await expect(band).not.toHaveAccessibleName(withoutDate.title);
  });

  test(`a band that is ${state} grows with large text and cuts nothing off`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openFilmBands(page, [lighthouse]);
    const band = page.getByTestId("lighthouse");
    if (state === "open") {
      await band.click();
    }
    const { height: regularHeight } = await measure(band);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    await expect.poll(async () => (await measure(band)).height).toBeGreaterThan(regularHeight);
    await expect.poll(() => findCutTexts(band)).toEqual([]);
  });
}

for (const { text, url, find } of [
  { text: "headings", url: "/", find: (page: Page) => page.getByRole("heading") },
  {
    text: "numbers",
    url: `${filmBandsUrl}/?films=${encodeURIComponent(JSON.stringify([lantern]))}`,
    find: (page: Page) => page.getByText(String(lantern.daysLeft), { exact: true }),
  },
]) {
  test(`${text} use the typeface of the app without loading it from elsewhere`, async ({
    page,
    baseURL,
  }) => {
    const own = [baseURL, filmBandsUrl].map((address) => new URL(address ?? "").origin);
    await page.route(
      ({ origin, protocol }) => protocol !== "data:" && !own.includes(origin),
      (route) => route.abort(),
    );
    await page.goto(url);

    const isLoaded = await find(page).evaluate((element) => {
      const family = getComputedStyle(element).fontFamily.split(",")[0]?.replaceAll('"', "");
      return [...document.fonts].some(
        (font) => font.family.replaceAll('"', "") === family && font.status === "loaded",
      );
    });
    expect(isLoaded).toBe(true);
  });
}
