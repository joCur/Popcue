import { expect, type Page, test } from "@playwright/test";
import { createDatabase } from "@popcue/db";
import { recentFilm } from "../invented-films.ts";
import { signInToNewAccount } from "../new-account.ts";
import { databaseUrl } from "../playwright.config.ts";
import { saveFilmsFor } from "../saved-films.ts";

const { db, close } = createDatabase(databaseUrl);

test.afterAll(() => close());

const timeZone = "America/New_York";

test.use({ timezoneId: timeZone });

const watchlist = (page: Page) => page.getByTestId("watchlist");
const seenFilms = (page: Page) => page.getByTestId("seen-screen").getByTestId(/^film-\d+$/);
const filmPage = (page: Page) => page.getByTestId("film-screen");

async function readSeen(page: Page): Promise<(string | null)[]> {
  return seenFilms(page).evaluateAll((cards) =>
    cards.map((card) => card.getAttribute("data-testid")),
  );
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("films are marked as seen one after the other without waiting, and leave the watchlist together", async ({
    page,
    context,
    baseURL,
  }) => {
    const userId = await signInToNewAccount(db, context, baseURL);
    const out = [9300001, 9300002, 9300003, 9300004, 9300005, 9300006, 9300007];
    await saveFilmsFor(
      db,
      userId,
      {
        ...Object.fromEntries(out.map((id, index) => [id, { US: -1 - index }])),
        9300010: { US: 5 },
      },
      timeZone,
    );
    await page.clock.install();
    await page.goto("/");
    const seenButton = (id: number) => watchlist(page).getByTestId(`film-${id}-seen`);
    await expect(watchlist(page).getByTestId("film-9300010")).toBeVisible();
    await expect(seenButton(9300010)).toHaveCount(0);
    await expect(page.getByTestId("open-seen")).toHaveCount(0);

    // Taps where the buttons were before the first one, so that nothing may move or cover them.
    await seenButton(9300007).scrollIntoViewIfNeeded();
    const places = new Map<number, { x: number; y: number }>();
    for (const id of out.slice(-4)) {
      const box = await seenButton(id).boundingBox();
      places.set(id, { x: (box?.x ?? 0) + 22, y: (box?.y ?? 0) + 22 });
    }
    const tap = async (id: number) => {
      const { x, y } = places.get(id) ?? { x: 0, y: 0 };
      await page.mouse.click(x, y);
    };
    for (const id of places.keys()) {
      await tap(id);
      await expect(seenButton(id)).toBeChecked();
    }
    await tap(9300005);
    await expect(seenButton(9300005)).not.toBeChecked();
    for (const id of [9300004, 9300006, 9300007]) {
      await expect(seenButton(id)).toBeChecked();
    }

    await page.clock.fastForward(10_000);
    await expect(watchlist(page).getByTestId(/^film-\d+-seen$/)).toHaveCount(4);
    await expect(seenButton(9300005)).not.toBeChecked();
    await page.getByTestId("open-seen").click();
    await expect(seenFilms(page)).toHaveCount(3);
    expect(await readSeen(page)).toEqual(["film-9300007", "film-9300006", "film-9300004"]);
  });
});

// The server knows these films, because their pages show them.
test("the page of a saved film offers to mark it as seen from the day of its release on", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(
    db,
    userId,
    { 9200025: { US: 0 }, 9200026: { US: 1 }, 9200027: { DE: -3 } },
    timeZone,
  );

  for (const id of [9200026, 9200027]) {
    await page.goto(`/film/${id}`);
    await expect(page.getByTestId("save-film")).toBeChecked();
    await expect(page.getByTestId("mark-seen")).toHaveCount(0);
  }
  await page.goto("/film/9200025");
  await expect(page.getByTestId("mark-seen")).not.toBeChecked();
  await page.getByTestId("mark-seen").click();

  await expect(page.getByTestId("mark-seen")).toBeChecked();
  await expect(page.getByTestId("save-film")).toHaveCount(0);

  await page.getByTestId("film-seen-action").click();
  await expect(page.getByTestId("mark-seen")).not.toBeChecked();
  await expect(page.getByTestId("save-film")).toBeChecked();
});

// On iOS the page grows out of the card, and removing the card before the page is closed makes the
// notice invisible.
test("a seen film can be put back on its page later, and its card stays until the page is closed", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { 9200028: { US: -3 } }, timeZone);
  await page.goto("/");
  const saved = watchlist(page).getByTestId("film-9200028");
  await saved.click();
  await filmPage(page).getByTestId("mark-seen").click();
  await expect(page.getByTestId("film-seen")).toBeVisible();
  await expect(saved).toHaveCount(1);
  await page.goBack();
  await expect(saved).toHaveCount(0);
  await expect(page.getByTestId("watchlist-empty")).toBeVisible();

  await page.reload();
  await page.getByTestId("open-seen").click();
  await seenFilms(page).click();
  await expect(filmPage(page).getByTestId("mark-seen")).toBeChecked();
  await filmPage(page).getByTestId("mark-seen").click();
  await expect(filmPage(page).getByTestId("save-film")).toBeChecked();
  await expect(filmPage(page).getByTestId("mark-seen")).not.toBeChecked();
  await expect(seenFilms(page)).toHaveCount(1);
  await page.goBack();
  await expect(page.getByTestId("seen-empty")).toBeVisible();
  await page.goBack();
  await expect(saved).toBeVisible();
});

test("a seen film is marked as such on Discover and not offered for saving", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await signInToNewAccount(db, context, baseURL);
  await saveFilmsFor(db, userId, { [recentFilm]: { US: -3 } }, timeZone);
  await page.goto("/");
  await watchlist(page).getByTestId(`film-${recentFilm}-seen`).click();
  await expect(watchlist(page).getByTestId(`film-${recentFilm}-seen`)).toBeChecked();

  await page.getByTestId("tab-discover").click();
  const section = page.getByTestId("section-recent");
  await expect(section.getByTestId(`film-${recentFilm}-seen`)).toBeChecked();
  await expect(section.getByTestId(`film-${recentFilm}-save`)).toHaveCount(0);

  await page.getByTestId("open-recent").click();
  const list = page.getByTestId("film-list-screen");
  await expect(list.getByTestId(`film-${recentFilm}-seen`)).toBeChecked();
  await expect(list.getByTestId(`film-${recentFilm}-save`)).toHaveCount(0);
});
