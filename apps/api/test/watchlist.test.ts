import { maxNoteLength, watchlistErrorSchema, watchlistResponseSchema } from "@popcue/contracts";
import { createTmdbSource } from "@popcue/movies";
import { createTmdbStandIn, tmdbFilms, tmdbToken } from "@popcue/movies/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createSession, createUser } from "./session.ts";

const { english, french, withoutPoster } = tmdbFilms;

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

const unreachable: typeof globalThis.fetch = () => Promise.reject(new TypeError("fetch failed"));

// Every call to `now` is a second later than the one before.
function createClock(start = "2027-01-10T12:00:00Z") {
  let time = Date.parse(start);
  return {
    now: () => {
      time += 1000;
      return new Date(time);
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

function createServer({
  fetch = createTmdbStandIn().fetch,
  now = createClock().now,
}: {
  fetch?: typeof globalThis.fetch;
  now?: () => Date;
} = {}) {
  return createTestApp({
    db: database.db,
    now,
    films: createTmdbSource({ token: tmdbToken, fetch }),
  });
}

async function signIn(server = createServer(), userId?: string) {
  const id = userId ?? (await createUser(database.db));
  const cookie = await createSession(database.db, {
    userId: id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  const send = async (method: string, path: string, app = server) =>
    app.request(`/api/watchlist${path}`, { method, headers: { cookie } });
  const patch = async (path: string, body: object) =>
    server.request(path, {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  interface Place {
    language?: string;
    country?: string;
    timeZone?: string;
    app?: typeof server;
  }
  const readLists = async ({
    language = "en",
    country = "DE",
    timeZone = "Europe/Berlin",
    app = server,
  }: Place = {}) => {
    const query = new URLSearchParams({ language, country, timeZone });
    const response = await send("GET", `?${query}`, app);
    expect(response.status).toBe(200);
    return watchlistResponseSchema.parse(await response.json());
  };

  return {
    userId: id,
    save: (film: { id: number }) => send("PUT", `/${film.id}`),
    remove: (film: { id: number }) => send("DELETE", `/${film.id}`),
    restore: (film: { id: number }) => send("POST", `/${film.id}/restore`),
    chooseCountry: (country: string) => patch("/api/settings", { country }),
    markSeen: (film: { id: number }) => send("PUT", `/${film.id}/seen`),
    unmarkSeen: (film: { id: number }) => send("DELETE", `/${film.id}/seen`),
    updateSeen: (film: { id: number }, update: object) =>
      patch(`/api/watchlist/${film.id}/seen`, update),
    setLeadTime: (film: { id: number }, leadTimeDays: number | null) =>
      patch(`/api/watchlist/${film.id}`, { leadTimeDays }),
    readWatchlist: async (place?: Place) => (await readLists(place)).films,
    readSeen: async (place?: Place) => (await readLists(place)).seen,
  };
}

type User = Awaited<ReturnType<typeof signIn>>;

async function readIds(
  user: User,
  place?: Parameters<User["readWatchlist"]>[0],
): Promise<number[]> {
  return (await user.readWatchlist(place)).map(({ id }) => id);
}

// None of the films has a date there, so the one saved last comes first.
const withoutDates = { country: "BR" };

async function readError(response: Response) {
  return watchlistErrorSchema.parse(await response.json()).error;
}

describe("the watchlist", () => {
  it("holds a saved film with its poster, and its title and date for the user", async () => {
    const ada = await signIn();

    expect((await ada.save(english)).status).toBe(204);

    const [film, ...others] = await ada.readWatchlist({ language: "de", country: "JP" });
    expect(others).toEqual([]);
    expect(film).toMatchObject({
      id: english.id,
      title: "Der letzte Leuchtturm",
      releaseDate: "2027-03-19",
      poster: { url: expect.stringContaining(english.poster_path) },
    });
  });

  it("holds a film without a poster and without a date in the country", async () => {
    const ada = await signIn();
    await ada.save(withoutPoster);

    expect(await ada.readWatchlist({ language: "sv", country: "JP" })).toEqual([
      {
        id: withoutPoster.id,
        title: withoutPoster.title,
        releaseDate: null,
        isOut: false,
        leadTimeDays: null,
        poster: null,
      },
    ]);
  });

  it("shows the dates of every country while TMDB is unreachable", async () => {
    const ada = await signIn();
    await ada.save(english);
    const restarted = createServer({ fetch: unreachable });

    const dates = await Promise.all(
      ["DE", "JP", "US", "FR"].map(async (country) => {
        const [film] = await ada.readWatchlist({ country, app: restarted });
        return film?.releaseDate;
      }),
    );

    expect(dates).toEqual(["2027-02-04", "2027-03-19", "2027-02-12", null]);
  });

  it("shows the dates as they were when anyone saved the film last", async () => {
    const clock = createClock();
    let film: object = english;
    const server = createServer({ now: clock.now, fetch: async () => Response.json(film) });
    const [ada, grace] = [await signIn(server), await signIn(server)];
    await ada.save(english);

    film = { ...english, release_dates: withoutPoster.release_dates };
    clock.advance(2 * 60 * 60 * 1000);
    await grace.save(english);

    const [before] = await ada.readWatchlist({ country: "US" });
    expect(before?.releaseDate).toMatch(/^1988-/);
  });

  it("holds a film once that was saved on two devices", async () => {
    const server = createServer();
    const phone = await signIn(server);
    const tablet = await signIn(server, phone.userId);

    const answers = await Promise.all([phone.save(english), tablet.save(english)]);
    answers.push(await phone.save(english));

    expect(answers.map(({ status }) => status)).toEqual([204, 204, 204]);
    expect(await readIds(tablet)).toEqual([english.id]);
  });

  it("belongs to one user, whom nobody else can take a film from or give one back to", async () => {
    const server = createServer();
    const [ada, grace] = [await signIn(server), await signIn(server)];
    await ada.save(english);
    await ada.save(french);
    await ada.remove(french);

    await grace.remove(english);
    expect((await grace.restore(french)).status).toBe(404);

    expect(await readIds(grace)).toEqual([]);
    expect(await readIds(ada)).toEqual([english.id]);
  });

  it.each([
    { method: "GET", path: "?language=en&timeZone=UTC" },
    { method: "PUT", path: `/${english.id}` },
    { method: "PATCH", path: `/${english.id}` },
    { method: "DELETE", path: `/${english.id}` },
    { method: "POST", path: `/${english.id}/restore` },
    { method: "PUT", path: `/${english.id}/seen` },
    { method: "PATCH", path: `/${english.id}/seen` },
    { method: "DELETE", path: `/${english.id}/seen` },
  ])("is out of reach without a session for $method $path", async ({ method, path }) => {
    const response = await createServer().request(`/api/watchlist${path}`, { method });

    expect(response.status).toBe(401);
  });

  it.each<{
    problem: string;
    id: number;
    fetch?: typeof globalThis.fetch;
    status: number;
    error: string;
  }>([
    { problem: "TMDB does not know", id: 9000003, status: 404, error: "film_not_found" },
    {
      problem: "TMDB cannot be asked about",
      id: english.id,
      fetch: unreachable,
      status: 502,
      error: "film_source_failed",
    },
    { problem: "has an impossible id", id: 2 ** 31, status: 400, error: "invalid_request" },
  ])("stays as it was when saving a film that $problem", async ({ id, fetch, status, error }) => {
    const ada = await signIn(createServer({ ...(fetch && { fetch }) }));

    const response = await ada.save({ id });

    expect(response.status).toBe(status);
    expect(await readError(response)).toBe(error);
    expect(await readIds(ada)).toEqual([]);
  });
});

type Dates = Record<string, string[]>;

// Answers like TMDB for films with these regular release dates by country. Changing them changes the
// answer.
function createFilmFetch(films: Record<number, Dates>): typeof globalThis.fetch {
  return async (input, init) => {
    const { host, pathname } = new URL(input instanceof Request ? input.url : input);
    if (host === "image.tmdb.org") {
      return createTmdbStandIn().fetch(input, init);
    }
    const id = Number(pathname.split("/").at(-1));
    const results = Object.entries(films[id] ?? {}).map(([country, dates]) => ({
      iso_3166_1: country,
      release_dates: dates.map((date) => ({ release_date: `${date}T00:00:00.000Z`, type: 3 })),
    }));
    return Response.json({ ...english, id, release_dates: { results } });
  };
}

const readDates = async (user: User, place?: Parameters<User["readWatchlist"]>[0]) =>
  (await user.readWatchlist(place)).map(({ id, releaseDate, isOut }) => ({
    id,
    releaseDate,
    isOut,
  }));

describe("the order of the watchlist", () => {
  it("is the next release, the films without a date and those that are out, by country", async () => {
    const films = {
      1: { DE: ["2026-12-17"], US: ["2027-05-01"] },
      2: { DE: ["2027-03-04"], US: ["2027-01-20"] },
      3: { US: ["2026-11-20"] },
      4: { DE: ["2027-01-14"] },
      5: { DE: ["2027-01-07", "1999-04-15"], US: ["2027-02-12"] },
    };
    const ada = await signIn(createServer({ fetch: createFilmFetch(films) }));
    for (const id of Object.keys(films)) {
      await ada.save({ id: Number(id) });
    }

    expect(await readDates(ada, { country: "DE" })).toEqual([
      { id: 4, releaseDate: "2027-01-14", isOut: false },
      { id: 2, releaseDate: "2027-03-04", isOut: false },
      { id: 3, releaseDate: null, isOut: false },
      { id: 5, releaseDate: "2027-01-07", isOut: true },
      { id: 1, releaseDate: "2026-12-17", isOut: true },
    ]);
    expect(await readDates(ada, { country: "US" })).toEqual([
      { id: 2, releaseDate: "2027-01-20", isOut: false },
      { id: 5, releaseDate: "2027-02-12", isOut: false },
      { id: 1, releaseDate: "2027-05-01", isOut: false },
      { id: 4, releaseDate: null, isOut: false },
      { id: 3, releaseDate: "2026-11-20", isOut: true },
    ]);
  });

  it("counts a film as out from the day after its start, where the user is", async () => {
    const fetch = createFilmFetch({ 1: { DE: ["2027-01-10"] } });
    const { now } = createClock("2027-01-10T23:30:00Z");
    const ada = await signIn(createServer({ fetch, now }));
    await ada.save({ id: 1 });

    const [inLisbon] = await ada.readWatchlist({ timeZone: "Europe/Lisbon" });
    const [inBerlin] = await ada.readWatchlist({ timeZone: "Europe/Berlin" });

    expect(inLisbon).toMatchObject({ releaseDate: "2027-01-10", isOut: false });
    expect(inBerlin).toMatchObject({ releaseDate: "2027-01-10", isOut: true });
  });
});

describe("a film that returns to cinemas", () => {
  const film = { id: 1 };
  const waiting = [{ id: 1, releaseDate: "2027-03-10", isOut: false }];
  const out = [{ id: 1, releaseDate: "2026-12-17", isOut: true }];

  // Ada has saved the film after its start, and its return becomes known when Grace saves it.
  async function announceReturn() {
    const clock = createClock();
    const films = { 1: { DE: ["2026-12-17"], US: ["2027-05-01"] } };
    const server = createServer({ now: clock.now, fetch: createFilmFetch(films) });
    const [ada, grace] = [await signIn(server), await signIn(server)];
    await ada.chooseCountry("DE");
    await ada.save(film);
    expect(await readDates(ada)).toEqual(out);

    films[1].DE.push("2027-03-10");
    clock.advance(2 * 60 * 60 * 1000);
    await grace.save(film);
    return { ada, grace, clock };
  }

  it("stays out for whoever had it among the films that are out, but not for others", async () => {
    const { ada, grace, clock } = await announceReturn();

    expect(await readDates(ada)).toEqual(out);
    expect(await readDates(grace)).toEqual(waiting);

    clock.advance(24 * 60 * 60 * 1000);
    await grace.save(film);
    expect(await readDates(ada)).toEqual(out);
  });

  it("is waited for by whoever removes it and saves it again", async () => {
    const { ada } = await announceReturn();

    await ada.remove(film);
    await ada.save(film);

    expect(await readDates(ada)).toEqual(waiting);
  });

  it("is waited for after a change of country, because only the dates count then", async () => {
    const { ada } = await announceReturn();

    await ada.chooseCountry("US");
    expect(await readDates(ada, { country: "US" })).toEqual([
      { id: 1, releaseDate: "2027-05-01", isOut: false },
    ]);

    await ada.chooseCountry("DE");
    expect(await readDates(ada)).toEqual(waiting);
  });
});

describe("removing a film", () => {
  it("takes it off the watchlist on all devices", async () => {
    const server = createServer();
    const phone = await signIn(server);
    const tablet = await signIn(server, phone.userId);
    await phone.save(english);
    await phone.save(french);

    expect((await phone.remove(english)).status).toBe(204);
    expect((await tablet.remove(english)).status).toBe(204);

    expect(await readIds(tablet)).toEqual([french.id]);
  });

  it("is undone with the entry as it was, in its old place", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.save(french);
    const before = await ada.readWatchlist(withoutDates);

    await ada.remove(english);
    expect((await ada.restore(english)).status).toBe(204);

    expect(before.map(({ id }) => id)).toEqual([french.id, english.id]);
    expect(await ada.readWatchlist(withoutDates)).toEqual(before);
  });

  it("is final once the film is saved again, which puts it first", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.save(french);

    await ada.remove(english);
    await ada.save(english);
    await ada.restore(english);

    expect(await readIds(ada, withoutDates)).toEqual([english.id, french.id]);
  });

  it("is final for a film removed long before another one", async () => {
    const clock = createClock();
    const ada = await signIn(createServer({ now: clock.now }));
    await ada.save(english);
    await ada.save(french);

    await ada.remove(english);
    clock.advance(2 * 60 * 60 * 1000);
    await ada.remove(french);

    const response = await ada.restore(english);
    expect(response.status).toBe(404);
    expect(await readError(response)).toBe("nothing_to_restore");
    expect((await ada.restore(french)).status).toBe(204);
    expect(await readIds(ada)).toEqual([french.id]);
  });
});

describe("a seen film", () => {
  const readSeenIds = async (user: User) => (await user.readSeen()).map(({ id }) => id);

  it("moves from the watchlist to the seen ones, of which the one marked last comes first", async () => {
    const server = createServer();
    const phone = await signIn(server);
    const tablet = await signIn(server, phone.userId);
    for (const film of [english, french, withoutPoster]) {
      await phone.save(film);
    }

    expect((await phone.markSeen(french)).status).toBe(204);
    expect((await phone.markSeen(english)).status).toBe(204);
    expect((await tablet.markSeen(french)).status).toBe(204);

    expect(await readIds(tablet)).toEqual([withoutPoster.id]);
    expect(await readSeenIds(tablet)).toEqual([english.id, french.id]);
    expect((await tablet.readSeen({ language: "de", country: "JP" }))[0]).toMatchObject({
      title: "Der letzte Leuchtturm",
      releaseDate: "2027-03-19",
      poster: { url: expect.stringContaining(english.poster_path) },
    });
  });

  it("comes back to its old place with its settings when that is undone", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.save(french);
    await ada.setLeadTime(english, 7);
    const before = await ada.readWatchlist(withoutDates);

    await ada.markSeen(english);
    expect((await ada.unmarkSeen(english)).status).toBe(204);

    expect(before.map(({ id }) => id)).toEqual([french.id, english.id]);
    expect(await ada.readWatchlist(withoutDates)).toEqual(before);
    expect(await readSeenIds(ada)).toEqual([]);
  });

  it("keeps the day of its past start when it returns to cinemas", async () => {
    const fetch = createFilmFetch({ 1: { DE: ["2026-12-17", "2027-03-10"] } });
    const ada = await signIn(createServer({ fetch }));
    await ada.save({ id: 1 });

    await ada.markSeen({ id: 1 });

    expect(await ada.readSeen()).toMatchObject([{ id: 1, releaseDate: "2026-12-17" }]);
  });

  it("has to be on the watchlist of the user before", async () => {
    const server = createServer();
    const [ada, grace] = [await signIn(server), await signIn(server)];
    await grace.save(english);
    await grace.save(french);
    await grace.markSeen(french);
    await ada.save(withoutPoster);
    await ada.remove(withoutPoster);

    const answers = [
      await ada.markSeen(english),
      await ada.unmarkSeen(french),
      await ada.markSeen(withoutPoster),
    ];

    for (const response of answers) {
      expect(response.status).toBe(404);
      expect(await readError(response)).toBe("film_not_saved");
    }
    expect(await readSeenIds(ada)).toEqual([]);
    expect(await readIds(grace)).toEqual([english.id]);
    expect(await readSeenIds(grace)).toEqual([french.id]);
  });

  it("starts anew on the watchlist when an app version that does not know seen films saves it", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.setLeadTime(english, 7);
    await ada.markSeen(english);

    await ada.save(english);

    expect(await ada.readWatchlist()).toMatchObject([{ id: english.id, leadTimeDays: null }]);
    expect(await readSeenIds(ada)).toEqual([]);
  });

  it("stays seen when a device with an outdated watchlist removes it", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);

    expect((await ada.remove(english)).status).toBe(204);

    expect(await readSeenIds(ada)).toEqual([english.id]);
  });
});

describe("what a user thinks of a seen film", () => {
  const readOpinions = async (user: User) =>
    (await user.readSeen()).map(({ id, rating, note }) => ({ id, rating, note }));

  it("is there on all their devices, and each part can be changed and taken back alone", async () => {
    const server = createServer();
    const phone = await signIn(server);
    const tablet = await signIn(server, phone.userId);
    await phone.save(english);
    await phone.markSeen(english);
    expect(await readOpinions(tablet)).toEqual([{ id: english.id, rating: null, note: null }]);

    expect((await phone.updateSeen(english, { rating: 10 })).status).toBe(204);
    await phone.updateSeen(english, { note: "  Quiet, and then that ending.\n" });
    expect(await readOpinions(tablet)).toEqual([
      { id: english.id, rating: 10, note: "Quiet, and then that ending." },
    ]);

    await tablet.updateSeen(english, { rating: 1 });
    await tablet.updateSeen(english, { note: null });
    expect(await readOpinions(phone)).toEqual([{ id: english.id, rating: 1, note: null }]);

    await tablet.updateSeen(english, { rating: null });
    expect(await readOpinions(phone)).toEqual([{ id: english.id, rating: null, note: null }]);
  });

  it("is still there when the film was back on the watchlist in between", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);
    await ada.updateSeen(english, { rating: 8, note: "Once more" });

    await ada.unmarkSeen(english);
    await ada.markSeen(english);

    expect(await readOpinions(ada)).toEqual([{ id: english.id, rating: 8, note: "Once more" }]);
  });

  it("outlives an app version that does not know seen films and saves the film again", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);
    await ada.updateSeen(english, { rating: 8, note: "Once more" });

    await ada.save(english);
    await ada.markSeen(english);

    expect(await readOpinions(ada)).toEqual([{ id: english.id, rating: 8, note: "Once more" }]);
  });

  it("is gone once the film is removed and saved again", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);
    await ada.updateSeen(english, { rating: 8, note: "Once more" });

    await ada.unmarkSeen(english);
    await ada.remove(english);
    await ada.save(english);
    await ada.markSeen(english);

    expect(await readOpinions(ada)).toEqual([{ id: english.id, rating: null, note: null }]);
  });

  it("cannot be read or changed by anyone else, or for a removed film", async () => {
    const server = createServer();
    const [ada, grace] = [await signIn(server), await signIn(server)];
    for (const user of [ada, grace]) {
      await user.save(english);
      await user.markSeen(english);
    }
    await grace.save(french);
    await grace.markSeen(french);
    await ada.save(withoutPoster);
    await ada.remove(withoutPoster);
    await grace.updateSeen(english, { rating: 9, note: "Mine" });

    await ada.updateSeen(english, { rating: 2 });
    for (const film of [french, withoutPoster]) {
      const response = await ada.updateSeen(film, { rating: 2 });
      expect(response.status).toBe(404);
      expect(await readError(response)).toBe("film_not_saved");
    }

    expect(await readOpinions(ada)).toEqual([{ id: english.id, rating: 2, note: null }]);
    expect(await readOpinions(grace)).toEqual([
      { id: french.id, rating: null, note: null },
      { id: english.id, rating: 9, note: "Mine" },
    ]);
  });

  it.each([
    { problem: "a rating below the scale", update: { rating: 0 } },
    { problem: "a rating above the scale", update: { rating: 11 } },
    { problem: "half a point", update: { rating: 7.5 } },
    { problem: "a note without text", update: { note: " \n" } },
    { problem: "a note that is too long", update: { note: "a".repeat(maxNoteLength + 1) } },
    { problem: "nothing to change", update: {} },
  ])("stays as it was after a request with $problem", async ({ update }) => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);
    await ada.updateSeen(english, { rating: 8, note: "Once more" });

    const response = await ada.updateSeen(english, update);

    expect(response.status).toBe(400);
    expect(await readError(response)).toBe("invalid_request");
    expect(await readOpinions(ada)).toEqual([{ id: english.id, rating: 8, note: "Once more" }]);
  });
});

describe("the year in which a film was seen", () => {
  const readYears = async (user: User, place?: Parameters<User["readSeen"]>[0]) =>
    (await user.readSeen(place)).map(({ id, seenYear }) => [id, seenYear]);

  it("is the one in which it was marked, where the user is", async () => {
    const { now } = createClock("2026-12-31T23:30:00Z");
    const ada = await signIn(createServer({ now }));
    await ada.save(english);
    await ada.markSeen(english);

    expect(await readYears(ada, { timeZone: "Europe/Lisbon" })).toEqual([[english.id, 2026]]);
    expect(await readYears(ada, { timeZone: "Europe/Berlin" })).toEqual([[english.id, 2027]]);
  });

  it("can be another one, which moves the film below those of later years", async () => {
    const ada = await signIn();
    for (const film of [french, withoutPoster, english]) {
      await ada.save(film);
      await ada.markSeen(film);
    }

    expect((await ada.updateSeen(english, { seenYear: 2026 })).status).toBe(204);

    expect(await readYears(ada)).toEqual([
      [withoutPoster.id, 2027],
      [french.id, 2027],
      [english.id, 2026],
    ]);
  });

  it("is forgotten when the film goes back to the watchlist", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.markSeen(english);
    await ada.updateSeen(english, { seenYear: 2025 });

    await ada.unmarkSeen(english);
    await ada.markSeen(english);

    expect(await readYears(ada)).toEqual([[english.id, 2027]]);
  });
});

describe("the lead time of a film", () => {
  const readLeadTimes = async (user: User) =>
    Object.fromEntries(
      (await user.readWatchlist()).map(({ id, leadTimeDays }) => [id, leadTimeDays]),
    );

  it("applies to that film of that user alone, until it is given up", async () => {
    const server = createServer();
    const [ada, grace] = [await signIn(server), await signIn(server)];
    for (const user of [ada, grace]) {
      await user.save(english);
      await user.save(french);
    }

    expect((await ada.setLeadTime(english, 56)).status).toBe(204);
    expect(await readLeadTimes(ada)).toEqual({ [english.id]: 56, [french.id]: null });
    expect(await readLeadTimes(grace)).toEqual({ [english.id]: null, [french.id]: null });

    expect((await ada.setLeadTime(english, null)).status).toBe(204);
    expect(await readLeadTimes(ada)).toEqual({ [english.id]: null, [french.id]: null });
  });

  it("stays when the film is saved twice, and comes back when its removal is undone", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.setLeadTime(english, 7);

    await ada.save(english);
    expect(await readLeadTimes(ada)).toEqual({ [english.id]: 7 });

    await ada.remove(english);
    await ada.restore(english);
    expect(await readLeadTimes(ada)).toEqual({ [english.id]: 7 });
  });

  it("is forgotten once a removed film is saved again", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.setLeadTime(english, 7);

    await ada.remove(english);
    await ada.save(english);

    expect(await readLeadTimes(ada)).toEqual({ [english.id]: null });
  });

  it("cannot be set for a film that is not on the user's watchlist", async () => {
    const server = createServer();
    const [ada, grace] = [await signIn(server), await signIn(server)];
    await grace.save(english);
    await ada.save(french);
    await ada.remove(french);

    for (const film of [english, french]) {
      const response = await ada.setLeadTime(film, 14);
      expect(response.status).toBe(404);
      expect(await readError(response)).toBe("film_not_saved");
    }
    await ada.restore(french);

    expect(await readLeadTimes(ada)).toEqual({ [french.id]: null });
    expect(await readLeadTimes(grace)).toEqual({ [english.id]: null });
  });

  it("stays as it was when the one to set is none of the choices", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.setLeadTime(english, 14);

    const response = await ada.setLeadTime(english, 10);

    expect(response.status).toBe(400);
    expect(await readError(response)).toBe("invalid_request");
    expect(await readLeadTimes(ada)).toEqual({ [english.id]: 14 });
  });
});
