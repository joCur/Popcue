import { filmListResponseSchema, genresResponseSchema } from "@popcue/contracts";
import { createTmdbSource } from "@popcue/movies";
import { createTmdbStandIn, inventFilm, tmdbFilms, tmdbToken } from "@popcue/movies/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

const today = "2027-01-10";

const horror = 27;
const drama = 18;

type InventedFilm = Parameters<typeof inventFilm>[0];

// Asks as somebody in Germany who is not signed in. The films are in the order of their popularity.
function createLists(
  invented: InventedFilm[],
  { now = () => new Date(`${today}T12:00:00Z`) }: { now?: () => Date } = {},
) {
  const tmdb = createTmdbStandIn(invented.map(inventFilm));
  const films = createTmdbSource({ token: tmdbToken, fetch: tmdb.fetch });
  const app = createTestApp({ db: database.db, now, films });

  const request = (name: string, parameters: Record<string, string> = {}) =>
    app.request(
      `/api/films/${name}?${new URLSearchParams({
        language: "en",
        country: "DE",
        timeZone: "Europe/Berlin",
        ...parameters,
      })}`,
    );

  async function readList(name: string, parameters?: Record<string, string>) {
    const response = await request(name, parameters);
    expect(response.status).toBe(200);
    return filmListResponseSchema.parse(await response.json());
  }

  // Reads a list to its end and returns the films of each answer.
  async function readAnswers(name: string, parameters?: Record<string, string>) {
    const answers = [];
    let cursor: string | null = null;
    do {
      const { films: listed, next } = await readList(name, {
        ...parameters,
        ...(cursor !== null && { cursor }),
      });
      answers.push(listed);
      cursor = next;
    } while (cursor !== null);
    return answers;
  }

  return { request, readList, readAnswers, tmdbRequests: tmdb.requests };
}

const inGermany = (day: string): InventedFilm["releases"] => ({ DE: [[day, 3]] });

function repeat<Item>(count: number, create: (index: number) => Item): Item[] {
  return Array.from({ length: count }, (_, index) => create(index));
}

describe("GET /api/films/upcoming", () => {
  it("lists every film once in the order of the dates, over as many answers as it takes", async () => {
    const releases = [
      // More than TMDB has on a page, all on the same day.
      ...repeat(45, () => ({ releases: inGermany("2027-01-21") })),
      ...repeat(12, (index) => ({ releases: inGermany(`2027-01-${11 + index}`) })),
      // The only one on its day, and it does not count because the film started before.
      {
        releases: {
          DE: [
            ["2026-05-07", 3],
            ["2027-01-25", 2],
          ],
        },
      } satisfies Omit<InventedFilm, "id">,
      ...repeat(25, () => ({ releases: inGermany("2027-01-27") })),
      ...repeat(5, (index) => ({ releases: inGermany(`20${28 + index}-06-01`) })),
    ];
    const { readAnswers } = createLists(
      releases.map((film, index) => ({ id: index + 1, ...film })),
    );

    const answers = await readAnswers("upcoming");

    const films = answers.flat();
    const dates = films.map(({ releaseDate }) => releaseDate);
    expect(answers.length).toBeGreaterThan(2);
    expect(answers.filter((answer) => answer.length === 0)).toEqual([]);
    expect(new Set(films.map(({ id }) => id)).size).toBe(45 + 12 + 25 + 5);
    expect(films).toHaveLength(45 + 12 + 25 + 5);
    expect(dates).toEqual(dates.toSorted());
  });

  it("puts the most popular one first among films of the same day", async () => {
    const { readList } = createLists([
      { id: 3, releases: inGermany("2027-02-04") },
      { id: 1, releases: inGermany("2027-01-14") },
      { id: 2, releases: inGermany("2027-02-04") },
    ]);

    const { films } = await readList("upcoming");

    expect(films.map(({ id }) => id)).toEqual([1, 3, 2]);
  });

  it.each<{ name: string; releases: InventedFilm["releases"]; expected: string | undefined }>([
    { name: "starts tomorrow", releases: inGermany("2027-01-11"), expected: "2027-01-11" },
    { name: "starts today", releases: inGermany(today), expected: undefined },
    { name: "started yesterday", releases: inGermany("2027-01-09"), expected: undefined },
    {
      name: "has only a limited release",
      releases: { DE: [["2027-01-14", 2]] },
      expected: "2027-01-14",
    },
    {
      name: "has a limited release before the regular one",
      releases: {
        DE: [
          ["2027-01-14", 2],
          ["2027-03-04", 3],
        ],
      },
      expected: "2027-03-04",
    },
    {
      name: "returns to all cinemas",
      releases: {
        DE: [
          ["1994-03-10", 3],
          ["2027-03-04", 3],
        ],
      },
      expected: "2027-03-04",
    },
    {
      name: "returns only to a few cinemas",
      releases: {
        DE: [
          ["2026-07-30", 3],
          ["2027-01-28", 2],
        ],
      },
      expected: undefined,
    },
    {
      name: "is only shown at a premiere and on discs",
      releases: {
        DE: [
          ["2027-01-14", 1],
          ["2027-03-04", 5],
        ],
      },
      expected: undefined,
    },
    {
      name: "starts only in another country",
      releases: { FR: [["2027-01-14", 3]] },
      expected: undefined,
    },
  ])("dates a film that $name with $expected", async ({ releases, expected }) => {
    const { readAnswers } = createLists([{ id: 1, releases }]);

    const films = (await readAnswers("upcoming")).flat();

    expect(films.map(({ releaseDate }) => releaseDate)).toEqual(expected ? [expected] : []);
  });

  it("tells which films many people look for", async () => {
    const { readList } = createLists([
      { id: 1, popularity: 41.9, releases: inGermany("2027-01-14") },
      { id: 2, popularity: 5, releases: inGermany("2027-01-14") },
      { id: 3, popularity: 4.9, releases: inGermany("2027-01-14") },
    ]);

    const { films } = await readList("upcoming");

    expect(films.map(({ id, isPopular }) => [id, isPopular])).toEqual([
      [1, true],
      [2, true],
      [3, false],
    ]);
  });

  it("follows the time zone of the user for what is today", async () => {
    const { readList } = createLists([{ id: 1, releases: inGermany("2027-01-11") }], {
      now: () => new Date("2027-01-10T23:30:00Z"),
    });

    const inBerlin = await readList("upcoming", { timeZone: "Europe/Berlin" });
    const inNewYork = await readList("upcoming", { timeZone: "America/New_York" });

    expect(inBerlin.films).toHaveLength(0);
    expect(inNewYork.films).toHaveLength(1);
  });
});

describe("GET /api/films/anticipated", () => {
  const films = [
    { id: 1, genre: horror, releases: inGermany("2027-12-16") },
    { id: 2, releases: inGermany("2027-01-07") },
    ...repeat(24, (index) => ({ id: 10 + index, releases: inGermany("2027-02-11") })),
    { id: 3, genre: horror, releases: inGermany("2027-01-14") },
    { id: 4, genre: horror, releases: { FR: [["2027-01-14", 3]] } },
  ] satisfies InventedFilm[];

  it("lists the films to come, the most popular one first", async () => {
    const { readAnswers } = createLists(films);

    const listed = (await readAnswers("anticipated")).flat().map(({ id }) => id);

    expect(listed).toEqual([1, ...repeat(24, (index) => 10 + index), 3]);
  });

  it("lists only those of a genre when asked for it", async () => {
    const { readList } = createLists(films);

    const { films: listed } = await readList("anticipated", { genre: String(horror) });

    expect(listed.map(({ id }) => id)).toEqual([1, 3]);
  });
});

describe("GET /api/films/recent", () => {
  it("lists what started within the last seven days, the most popular one first", async () => {
    const { readList } = createLists([
      { id: 1, releases: inGermany("2027-01-04") },
      { id: 2, releases: inGermany("2027-01-03") },
      { id: 3, releases: inGermany(today) },
      { id: 4, releases: inGermany("2027-01-11") },
    ]);

    const { films, next } = await readList("recent");

    expect(films.map(({ id }) => id)).toEqual([1, 3]);
    expect(next).toBeNull();
  });
});

describe("GET /api/films/trending", () => {
  it("lists the films of the week in TMDB's order, with the date in the country or the year", async () => {
    const { readAnswers } = createLists([
      { id: 1, releases: { US: [["2026-12-18", 3]] } },
      {
        id: 2,
        releases: {
          US: [["2026-12-18", 3]],
          DE: [["2027-01-14", 3]],
        },
      },
      ...repeat(20, (index) => ({ id: 10 + index, releases: inGermany("2026-11-05") })),
    ]);

    const [first = [], second = []] = await readAnswers("trending");

    expect(first.slice(0, 3)).toMatchObject([
      { id: 1, releaseDate: null, year: 2026 },
      { id: 2, releaseDate: "2027-01-14" },
      { id: 10, releaseDate: "2026-11-05" },
    ]);
    expect(second.map(({ id }) => id)).toEqual([28, 29]);
  });

  it("needs no country", async () => {
    const app = createTestApp({ db: database.db });

    const response = await app.request("/api/films/trending?language=en&timeZone=UTC");

    const { films } = filmListResponseSchema.parse(await response.json());
    expect(films).toHaveLength(Object.keys(tmdbFilms).length);
    expect(films.every(({ releaseDate }) => releaseDate === null)).toBe(true);
  });
});

describe("GET /api/films/genres", () => {
  it("names the genres with at least three films to come in the country", async () => {
    const { request } = createLists([
      ...[1, 2, 3].map((id) => ({ id, genre: drama, releases: inGermany("2027-01-14") })),
      ...[4, 5].map((id) => ({ id, genre: horror, releases: inGermany("2027-01-14") })),
      { id: 6, genre: horror, releases: { FR: [["2027-01-14", 3]] } },
      { id: 7, genre: horror, releases: inGermany("2027-01-07") },
    ]);

    const response = await request("genres");

    expect(genresResponseSchema.parse(await response.json())).toEqual({
      genres: [{ id: drama, name: "Drama" }],
    });
  });
});

describe("the lists of films", () => {
  it.each(["upcoming", "anticipated", "recent", "genres"])(
    "refuse to answer for %s without a country",
    async (name) => {
      const app = createTestApp({ db: database.db });

      const response = await app.request(`/api/films/${name}?language=en&timeZone=UTC`);

      expect(response.status).toBe(400);
    },
  );

  it.each(["upcoming", "anticipated", "recent", "trending"])(
    "ask TMDB once an hour for %s, however many people look",
    async (name) => {
      let now = new Date("2027-01-10T12:00:00Z");
      const { readList, tmdbRequests } = createLists(
        [{ id: 1, releases: inGermany("2027-01-14") }],
        { now: () => now },
      );

      await readList(name);
      const asked = tmdbRequests.length;
      now = new Date("2027-01-10T12:59:59Z");
      await readList(name, { language: "de" });
      expect(tmdbRequests).toHaveLength(asked);

      now = new Date("2027-01-10T13:00:00Z");
      await readList(name);
      expect(tmdbRequests).toHaveLength(2 * asked);
    },
  );
});
