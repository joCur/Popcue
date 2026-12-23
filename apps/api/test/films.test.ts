import { filmErrorSchema, filmResponseSchema } from "@popcue/contracts";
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

function createFilmApp({
  now = () => new Date("2027-01-10T12:00:00Z"),
  fetch = createTmdbStandIn().fetch,
}: {
  now?: () => Date;
  fetch?: typeof globalThis.fetch;
} = {}) {
  const films = createTmdbSource({ token: tmdbToken, fetch, timeoutMs: 100 });
  const app = createTestApp({ db: database.db, now, films });
  return async (
    film: { id: number },
    {
      language = "en",
      country = "DE",
      timeZone = "Europe/Berlin",
      trailerLanguage,
    }: {
      language?: string;
      country?: string | null;
      timeZone?: string;
      trailerLanguage?: string;
    } = {},
  ) =>
    app.request(
      `/api/films/${film.id}?${new URLSearchParams({
        language,
        ...(country && { country }),
        timeZone,
        ...(trailerLanguage && { trailerLanguage }),
      })}`,
    );
}

async function readFilm(response: Response) {
  expect(response.status).toBe(200);
  return filmResponseSchema.parse(await response.json());
}

describe("GET /api/films/:id", () => {
  it.each([
    { timeZone: "America/New_York", day: "still the day of a release", expected: "2027-02-04" },
    { timeZone: "Europe/Berlin", day: "already the day after it", expected: "2027-11-11" },
  ])("states the release that counts where it is $day", async ({ timeZone, expected }) => {
    const request = createFilmApp({ now: () => new Date("2027-02-04T23:30:00Z") });

    const film = await readFilm(await request(english, { country: "DE", timeZone }));

    expect(film.releaseDate).toBe(expected);
  });

  it.each([
    { name: "the film is only on at a festival and online", country: "CH" },
    { name: "no release is known", country: "FR" },
  ])("states no release date for a country where $name", async ({ country }) => {
    const request = createFilmApp();

    const film = await readFilm(await request(english, { country }));

    expect(film.releaseDate).toBeNull();
  });

  it("states no release date while the country is not known", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(english, { country: null }));

    expect(film.releaseDate).toBeNull();
  });

  it("states the description, the runtime and the genres", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(english));

    expect(film).toMatchObject({
      description: english.overview,
      runtime: 104,
      genres: [
        { id: 18, name: "Drama" },
        { id: 10749, name: "Romance" },
      ],
    });
  });

  it("states no runtime for a film where TMDB has none", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(withoutPoster));

    expect(film.runtime).toBeNull();
  });

  it.each([
    {
      name: "the latest official one on YouTube in the language of the app",
      film: english,
      language: "de",
      expected: { youtubeId: "inventedV04" },
    },
    {
      name: "the English one for a film without one in the language of the app",
      film: french,
      language: "de",
      expected: { youtubeId: "inventedV08" },
    },
    { name: "none for a film without any", film: withoutPoster, language: "de", expected: null },
  ])("states $name as the trailer", async ({ film: { id }, language, expected }) => {
    const request = createFilmApp();

    const film = await readFilm(await request({ id }, { language }));

    expect(film.trailer).toEqual(expected);
  });

  it("states the trailer in the language asked for, with the texts in that of the app", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(english, { language: "de", trailerLanguage: "en" }));

    expect(film.trailer).toEqual({ youtubeId: "inventedV05" });
    expect(film.title).toBe("Der letzte Leuchtturm");
  });

  it("states the trailer in the language of the app without one in the language asked for", async () => {
    const results = english.videos.results.filter(({ iso_639_1: language }) => language === "de");
    const request = createFilmApp({
      fetch: async () => Response.json({ ...english, videos: { results } }),
    });

    const film = await readFilm(await request(english, { language: "de", trailerLanguage: "en" }));

    expect(film.trailer).toEqual({ youtubeId: "inventedV04" });
  });

  it("states the first twelve actors in the order of the credits, each of them once", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(english));

    expect(film.cast.map(({ name }) => name)).toEqual([
      "Imogen Farrow",
      "Teodor Lindqvist",
      "Marisol Quintero",
      "Osric Bellweather",
      "Nkechi Adeyemi-Harrow",
      "Florian Achterberg",
      "Saoirse Callaghan",
      "Kenji Morisawa",
      "Beatrix Oyelaran",
      "Luca Ferrantelli",
      "Ottoline Graves",
      "Ravi Chandrasekar-Holt",
    ]);
  });

  it.each([
    {
      name: "the role named first for someone with several",
      actor: "Imogen Farrow",
      role: { name: "Ada Penhale", isVoice: false },
    },
    { name: "no role where TMDB has none", actor: "Marisol Quintero", role: null },
    {
      name: "that somebody is only heard",
      actor: "Osric Bellweather",
      role: { name: "The Lighthouse", isVoice: true },
    },
    {
      name: "the other notes about a voice",
      actor: "Ravi Chandrasekar-Holt",
      role: { name: "Radio Announcer (uncredited)", isVoice: true },
    },
  ])("states $name", async ({ actor, role }) => {
    const request = createFilmApp();

    const film = await readFilm(await request(english));

    expect(film.cast.find(({ name }) => name === actor)?.role).toEqual(role);
  });

  it("states the photo of an actor, or none where TMDB has none", async () => {
    const request = createFilmApp();

    const { cast } = await readFilm(await request(english));

    expect(cast[0]?.photoUrl).toContain(english.credits.cast[0]?.profile_path);
    expect(cast[1]?.photoUrl).toBeNull();
  });

  it("states no actors for a film whose cast is not known", async () => {
    const request = createFilmApp();

    const film = await readFilm(await request(withoutPoster));

    expect(film.cast).toEqual([]);
  });

  it("asks TMDB once for the dates of all countries and the texts in all languages", async () => {
    const tmdb = createTmdbStandIn();
    const request = createFilmApp({ fetch: tmdb.fetch });

    const films = await Promise.all(
      [
        { country: "DE", language: "de" },
        { country: "JP", language: "ja" },
        { country: "US", language: "en" },
      ].map(async (person) => readFilm(await request(english, person))),
    );

    expect(films.map(({ title, releaseDate }) => ({ title, releaseDate }))).toEqual([
      { title: "Der letzte Leuchtturm", releaseDate: "2027-02-04" },
      { title: "The Last Lighthouse", releaseDate: "2027-03-19" },
      { title: "The Last Lighthouse", releaseDate: "2027-02-12" },
    ]);
    expect(tmdb.requests).toHaveLength(1);
  });

  it("asks TMDB again after an hour", async () => {
    const tmdb = createTmdbStandIn();
    let now = new Date("2027-01-10T12:00:00Z");
    const request = createFilmApp({ now: () => now, fetch: tmdb.fetch });

    await request(english);
    now = new Date("2027-01-10T12:59:59Z");
    await request(english);
    expect(tmdb.requests).toHaveLength(1);

    now = new Date("2027-01-10T13:00:00Z");
    await request(english);
    expect(tmdb.requests).toHaveLength(2);
  });

  it("states the poster with its colour, which is read once per poster", async () => {
    const tmdb = createTmdbStandIn();
    let now = new Date("2027-01-10T12:00:00Z");
    const request = createFilmApp({ now: () => now, fetch: tmdb.fetch });

    const first = await readFilm(await request(english));
    now = new Date("2027-01-10T14:00:00Z");
    const later = await readFilm(await request(english));

    expect(first.poster?.url).toContain(english.poster_path);
    expect(first.poster?.color).not.toBeNull();
    expect(later.poster).toEqual(first.poster);
    expect(tmdb.posterRequests).toHaveLength(1);
  });

  it("states no poster for a film without one", async () => {
    const request = createFilmApp({
      fetch: async () => Response.json({ ...english, poster_path: null }),
    });

    const film = await readFilm(await request(english));

    expect(film.poster).toBeNull();
  });

  it.each<{ problem: string; fetchPoster: typeof globalThis.fetch }>([
    { problem: "is unreachable", fetchPoster: () => Promise.reject(new TypeError("fetch failed")) },
    { problem: "is missing", fetchPoster: async () => new Response("", { status: 404 }) },
    { problem: "is not a picture", fetchPoster: async () => new Response("<!doctype html>") },
  ])("states a film without a colour when its poster $problem", async ({ fetchPoster }) => {
    const request = createFilmApp({
      fetch: (input, init) =>
        String(input).includes(english.poster_path)
          ? fetchPoster(input, init)
          : createTmdbStandIn().fetch(input, init),
    });

    const film = await readFilm(await request(english));

    expect(film.title).toBe(english.title);
    expect(film.poster?.color).toBeNull();
  });

  it("says so when TMDB has no such film", async () => {
    const request = createFilmApp();

    const response = await request({ id: 9000003 });

    expect(response.status).toBe(404);
    expect(filmErrorSchema.parse(await response.json())).toEqual({ error: "film_not_found" });
  });

  it.each<{ problem: string; fetch: typeof globalThis.fetch }>([
    {
      problem: "does not answer in time",
      fetch: (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    },
    { problem: "is unreachable", fetch: () => Promise.reject(new TypeError("fetch failed")) },
    {
      problem: "refuses the token",
      fetch: async () => Response.json({ success: false, status_code: 7 }, { status: 401 }),
    },
    { problem: "answers with a web page", fetch: async () => new Response("<!doctype html>") },
    {
      problem: "leaves out the release dates",
      fetch: async () => Response.json({ ...french, release_dates: undefined }),
    },
  ])("reports an error and keeps the films it has when TMDB $problem", async ({ fetch }) => {
    const working = createTmdbStandIn().fetch;
    let current = working;
    const request = createFilmApp({ fetch: (...parameters) => current(...parameters) });
    const before = await readFilm(await request(english));

    current = fetch;
    const failed = await request(french);
    const during = await readFilm(await request(english));
    current = working;
    const after = await readFilm(await request(french));

    expect(failed.status).toBe(502);
    expect(filmErrorSchema.parse(await failed.json())).toEqual({ error: "film_source_failed" });
    expect(during).toEqual(before);
    expect(after.title).toBe("The River Lantern");
  });
});
