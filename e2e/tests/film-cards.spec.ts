import { expect, type Locator, type Page, test } from "@playwright/test";
import { tmdbFilms } from "@popcue/movies/fixtures";
import { filmCardsUrl } from "../playwright.config.ts";

const posterUrl = "https://images.example/poster.svg";
const poster = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="3"/>';

const lighthouse = {
  testID: "lighthouse",
  title: "The Last Lighthouse of the Northern Islands",
  poster: { url: posterUrl, color: "#2f8f3a" },
  releaseDate: "2027-02-04",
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

function filmCardsPage(films: object[]): string {
  return `${filmCardsUrl}/?films=${encodeURIComponent(JSON.stringify(films))}`;
}

async function openFilmCards(page: Page, films: object[]) {
  await page.route(posterUrl, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: poster }),
  );
  await page.goto(filmCardsPage(films));
}

async function measure(element: Locator) {
  const box = await element.boundingBox();
  if (!box) {
    throw new Error("The element is not on the page");
  }
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

function surfaceColor(card: Locator): Promise<string> {
  return card.evaluate((element) => getComputedStyle(element).backgroundColor);
}

// Texts of a card that reach beyond its edges or into its poster or its button.
function findCutTexts(card: Locator): Promise<string[]> {
  return card.evaluate((element) => {
    const visible = element.getBoundingClientRect();
    const testID = element.getAttribute("data-testid");
    const obstacles = [`${testID}-poster`, `${testID}-save`]
      .map((name) => document.querySelector(`[data-testid="${name}"]`)?.getBoundingClientRect())
      .filter((obstacle) => obstacle !== undefined);
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const cut: string[] = [];
    while (texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(texts.currentNode);
      for (const { left, right, top: lineTop, bottom: lineBottom } of range.getClientRects()) {
        // A line includes empty space above and below the letters.
        const top = lineTop + (lineBottom - lineTop) / 5;
        const bottom = lineBottom - (lineBottom - lineTop) / 5;
        const isInside =
          left >= visible.left &&
          right <= visible.right &&
          top >= visible.top &&
          bottom <= visible.bottom;
        const isCovered = obstacles.some(
          (obstacle) =>
            right > obstacle.left &&
            left < obstacle.right &&
            bottom > obstacle.top &&
            top < obstacle.bottom,
        );
        if (!isInside || isCovered) {
          cut.push(texts.currentNode.textContent ?? "");
        }
      }
    }
    return cut;
  });
}

test("a film is a card with the whole poster on the left", async ({ page }) => {
  await openFilmCards(page, [lighthouse, { ...lantern, hasSaveButton: true }]);
  const cards = [page.getByTestId("lighthouse"), page.getByTestId("lantern")];

  for (const card of cards) {
    const { x, right } = await measure(card);
    expect(x).toBe(20);
    expect(right).toBe(370);
    const { x: left, width, height } = await measure(card.getByTestId(/-poster$/));
    expect(left).toBe(28);
    expect(width / height).toBeCloseTo(2 / 3);
  }
});

test("only a large card has the colour of its poster", async ({ page }) => {
  await openFilmCards(page, [
    { ...lighthouse, isLarge: true },
    { ...lantern, isLarge: true },
    { ...lighthouse, testID: "small" },
    { ...withoutPoster, isLarge: true },
  ]);

  const [green, yellow, small, neutral] = await Promise.all(
    ["lighthouse", "lantern", "small", "without-poster"].map((testID) =>
      surfaceColor(page.getByTestId(testID)),
    ),
  );
  expect(small).toBe(neutral);
  expect(new Set([green, yellow, neutral]).size).toBe(3);
});

test("on the right is either the number of days or the save button", async ({ page }) => {
  await openFilmCards(page, [lighthouse, { ...lantern, hasSaveButton: true }]);

  await expect(page.getByTestId("lighthouse-days")).toHaveText("44");
  await expect(page.getByTestId("lighthouse-save")).toHaveCount(0);

  await expect(page.getByTestId("lantern-days")).toHaveCount(0);
  await expect(page.getByTestId("lantern-date")).toContainText("106");
  const saveButton = page.getByTestId("lantern-save");
  await expect(saveButton).not.toBeChecked();
  await saveButton.click();
  await expect(saveButton).toBeChecked();
});

test("number and date of a large card are level with the edges of its poster", async ({ page }) => {
  await openFilmCards(page, [{ ...lantern, isLarge: true }]);
  const { y: top, bottom } = await measure(page.getByTestId("lantern-poster"));
  const number = await measure(page.getByTestId("lantern-days"));
  const date = await measure(page.getByTestId("lantern-date"));

  // A fifth of the line above the digits is empty.
  expect(Math.abs(number.y + number.height / 5 - top)).toBeLessThan(2);
  expect(Math.abs(date.bottom - bottom)).toBeLessThan(2);
});

test("a film without a poster keeps its texts in place", async ({ page }) => {
  await openFilmCards(page, [lantern, withoutPoster]);
  const card = page.getByTestId("without-poster");

  await expect(card.getByTestId("without-poster-poster")).toHaveCount(0);
  const { x } = await measure(page.getByTestId("without-poster-date"));
  expect(x).toBe((await measure(page.getByTestId("lantern-date"))).x);
});

for (const look of [{ isLarge: true }, { hasSaveButton: true }, {}]) {
  const name = Object.keys(look)[0] ?? "neither";

  test(`a film without a date says so (${name})`, async ({ page }) => {
    await openFilmCards(page, [{ ...withoutDate, ...look }]);
    const card = page.getByTestId("without-date");

    await expect(card.getByTestId("without-date-date")).toHaveText(/\S/);
    await expect(card.getByTestId("without-date-days")).toHaveCount(0);
    await expect(card).not.toHaveAccessibleName(withoutDate.title);
  });

  test(`a card grows with large text and cuts nothing off (${name})`, async ({ page }) => {
    await openFilmCards(page, [{ ...lighthouse, ...look }]);
    const card = page.getByTestId("lighthouse");
    const { height: regularHeight } = await measure(card);
    expect(await findCutTexts(card)).toEqual([]);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });

    await expect.poll(async () => (await measure(card)).height).toBeGreaterThan(regularHeight);
    expect(await findCutTexts(card)).toEqual([]);
  });
}

for (const { text, url, find } of [
  { text: "headings", url: "/", find: (page: Page) => page.getByRole("heading", { level: 1 }) },
  {
    text: "numbers",
    url: filmCardsPage([lantern]),
    find: (page: Page) => page.getByTestId("lantern-days"),
  },
]) {
  test(`${text} use the typeface of the app without loading it from elsewhere`, async ({
    page,
    baseURL,
  }) => {
    const own = [baseURL, filmCardsUrl].map((address) => new URL(address ?? "").origin);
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

// iOS puts the letters on the lower end of their line and cuts off what is higher than the line. A
// browser shows it all the same, so this measures instead of looking.
for (const { name, shown, url } of [
  {
    name: "cards",
    shown: "lighthouse-days",
    url: filmCardsPage([
      { ...lighthouse, isLarge: true },
      { ...lantern, isLarge: true, daysLeft: 0 },
      { ...lantern, testID: "distant", isLarge: true, daysLeft: 1200 },
      withoutPoster,
      { ...withoutPoster, testID: "today", daysLeft: 0 },
    ]),
  },
  { name: "the page of a film", shown: "film-title", url: `/film/${tmdbFilms.english.id}` },
  { name: "the watchlist", shown: "watchlist-signed-out", url: "/" },
  { name: "Discover", shown: "search-film", url: "/discover" },
  { name: "the settings", shown: "open-sign-in", url: "/settings" },
  { name: "the sign-in", shown: "development-sign-in", url: "/sign-in" },
]) {
  test(`no letter or digit is higher than its line on ${name}`, async ({ page }) => {
    // Before the release of the film, so that its page shows the number of days.
    await page.clock.setFixedTime(new Date("2027-01-10T12:00:00"));
    await page.route("https://image.tmdb.org/**", (route) => route.abort());
    await page.goto(url);
    await expect(page.getByTestId(shown)).toBeVisible();

    const { checked, cut } = await page.evaluate(() => {
      const canvas = document.createElement("canvas").getContext("2d");
      const texts = [...document.querySelectorAll("*")].filter(
        (element) =>
          element.childElementCount === 0 &&
          element.textContent &&
          getComputedStyle(element).fontFamily.includes("Bricolage"),
      );
      const isCut = (element: Element) => {
        const { fontFamily, fontSize, lineHeight } = getComputedStyle(element);
        if (!canvas) {
          throw new Error("The browser cannot measure text");
        }
        canvas.font = `${fontSize} ${fontFamily}`;
        const isNumber = /^\d+$/.test(element.textContent ?? "");
        const { actualBoundingBoxAscent, fontBoundingBoxDescent } = canvas.measureText(
          isNumber ? (element.textContent ?? "") : "ÄÖÜ",
        );
        return actualBoundingBoxAscent + fontBoundingBoxDescent > Number.parseFloat(lineHeight);
      };
      return { checked: texts.length, cut: texts.filter(isCut).map((text) => text.textContent) };
    });
    expect(checked).toBeGreaterThan(0);
    expect(cut).toEqual([]);
  });
}
