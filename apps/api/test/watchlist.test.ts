import { watchlistErrorSchema, watchlistResponseSchema } from "@popcue/contracts";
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

  return {
    userId: id,
    save: (film: { id: number }) => send("PUT", `/${film.id}`),
    remove: (film: { id: number }) => send("DELETE", `/${film.id}`),
    restore: (film: { id: number }) => send("POST", `/${film.id}/restore`),
    readWatchlist: async ({
      language = "en",
      country = "DE",
      app = server,
    }: {
      language?: string;
      country?: string;
      app?: typeof server;
    } = {}) => {
      const query = new URLSearchParams({ language, country, timeZone: "Europe/Berlin" });
      const response = await send("GET", `?${query}`, app);
      expect(response.status).toBe(200);
      return watchlistResponseSchema.parse(await response.json()).films;
    },
  };
}

type User = Awaited<ReturnType<typeof signIn>>;

async function readIds(user: User): Promise<number[]> {
  return (await user.readWatchlist()).map(({ id }) => id);
}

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
      { id: withoutPoster.id, title: withoutPoster.title, releaseDate: null, poster: null },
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
    { method: "DELETE", path: `/${english.id}` },
    { method: "POST", path: `/${english.id}/restore` },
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
    const before = await ada.readWatchlist();

    await ada.remove(english);
    expect((await ada.restore(english)).status).toBe(204);

    expect(before.map(({ id }) => id)).toEqual([french.id, english.id]);
    expect(await ada.readWatchlist()).toEqual(before);
  });

  it("is final once the film is saved again, which puts it first", async () => {
    const ada = await signIn();
    await ada.save(english);
    await ada.save(french);

    await ada.remove(english);
    await ada.save(english);
    await ada.restore(english);

    expect(await readIds(ada)).toEqual([english.id, french.id]);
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
