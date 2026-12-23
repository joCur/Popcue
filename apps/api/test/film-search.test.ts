import { filmErrorSchema, filmSearchResponseSchema } from "@popcue/contracts";
import { createTmdbSource } from "@popcue/movies";
import { createTmdbStandIn, tmdbFilms, tmdbToken } from "@popcue/movies/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";

const { english, french, withoutPoster } = tmdbFilms;

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

function createSearch({
  now = () => new Date("2027-01-10T12:00:00Z"),
  fetch = createTmdbStandIn().fetch,
}: {
  now?: () => Date;
  fetch?: typeof globalThis.fetch;
} = {}) {
  const films = createTmdbSource({ token: tmdbToken, fetch, timeoutMs: 100 });
  const app = createTestApp({ db: database.db, now, films });
  return async (query: string, person: { language?: string; country?: string } = {}) =>
    app.request(
      `/api/films?${new URLSearchParams({
        query,
        language: "en",
        timeZone: "Europe/Berlin",
        ...person,
      })}`,
    );
}

async function readFilms(response: Response) {
  expect(response.status).toBe(200);
  return filmSearchResponseSchema.parse(await response.json()).films;
}

describe("GET /api/films", () => {
  it.each([
    { name: "the title in the language of the app", query: "laterne auf dem fluss" },
    { name: "the original title", query: "La Lanterne du fleuve" },
  ])("finds a film by $name", async ({ query }) => {
    const search = createSearch();

    const films = await readFilms(await search(query, { language: "de", country: "FR" }));

    expect(films).toEqual([
      {
        id: french.id,
        title: "Die Laterne auf dem Fluss",
        releaseDate: "2027-04-07",
        year: 2027,
        poster: { url: expect.stringContaining(french.poster_path), color: expect.any(String) },
      },
    ]);
  });

  it.each([
    { name: "the next one in the country", country: "US", expected: "2027-02-12" },
    { name: "none where the country has no cinema release", country: "CH", expected: null },
    { name: "none where the country is not known", country: undefined, expected: null },
  ])("states $name as the release date, whatever TMDB lists", async ({ country, expected }) => {
    const search = createSearch();

    const [film] = await readFilms(await search("lighthouse", country ? { country } : {}));

    expect(film).toMatchObject({ id: english.id, releaseDate: expected, year: 2027 });
  });

  it("states no year for a film without any release", async () => {
    const tmdb = createTmdbStandIn();
    const search = createSearch({
      fetch: async (input, init) =>
        String(input).includes(`/movie/${withoutPoster.id}`)
          ? Response.json({ ...withoutPoster, release_date: "", release_dates: { results: [] } })
          : tmdb.fetch(input, init),
    });

    const films = await readFilms(await search("paper harbour", { country: "US" }));

    expect(films).toEqual([
      {
        id: withoutPoster.id,
        title: "The Paper Harbour",
        releaseDate: null,
        year: null,
        poster: null,
      },
    ]);
  });

  it("finds nothing where no title matches", async () => {
    const search = createSearch();

    expect(await readFilms(await search("submarine", { country: "DE" }))).toEqual([]);
  });

  it("leaves out a film that TMDB has removed since", async () => {
    const tmdb = createTmdbStandIn();
    const search = createSearch({
      fetch: async (input, init) =>
        String(input).includes(`/movie/${english.id}`)
          ? new Response("", { status: 404 })
          : tmdb.fetch(input, init),
    });

    const films = await readFilms(await search("the", { country: "DE" }));

    expect(films.map(({ id }) => id)).toEqual([french.id, withoutPoster.id]);
  });

  it("asks TMDB once for the same search and again after an hour", async () => {
    const tmdb = createTmdbStandIn();
    let now = new Date("2027-01-10T12:00:00Z");
    const search = createSearch({ now: () => now, fetch: tmdb.fetch });
    const countSearches = () =>
      tmdb.requests.filter(({ pathname }) => pathname === "/3/search/movie").length;

    await search("lighthouse", { country: "DE" });
    now = new Date("2027-01-10T12:59:59Z");
    await search(" lighthouse ", { country: "JP" });
    expect(countSearches()).toBe(1);

    now = new Date("2027-01-10T13:00:00Z");
    await search("lighthouse", { country: "DE" });
    expect(countSearches()).toBe(2);
  });

  it("ranks the films for each language by itself", async () => {
    const tmdb = createTmdbStandIn();
    const search = createSearch({ fetch: tmdb.fetch });

    await search("lighthouse", { language: "de" });
    await search("lighthouse", { language: "en" });

    expect(
      tmdb.requests
        .filter(({ pathname }) => pathname === "/3/search/movie")
        .map(({ searchParams }) => searchParams.get("language")),
    ).toEqual(["de", "en"]);
  });

  it.each([
    { problem: "the search", path: "/3/search/movie" },
    { problem: "one of the films", path: `/3/movie/${french.id}` },
  ])(
    "reports an error when TMDB fails for $problem, and works once it answers",
    async ({ path }) => {
      const tmdb = createTmdbStandIn();
      let isFailing = true;
      const search = createSearch({
        fetch: async (input, init) =>
          isFailing && String(input).includes(path)
            ? new Response("", { status: 503 })
            : tmdb.fetch(input, init),
      });

      const failed = await search("the", { country: "DE" });
      isFailing = false;
      const retried = await readFilms(await search("the", { country: "DE" }));

      expect(failed.status).toBe(502);
      expect(filmErrorSchema.parse(await failed.json())).toEqual({ error: "film_source_failed" });
      expect(retried).toHaveLength(3);
    },
  );
});
