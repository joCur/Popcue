import { randomUUID } from "node:crypto";
import { type AppLanguage, watchlistResponseSchema } from "@popcue/contracts";
import { film, notification } from "@popcue/db";
import { createTmdbSource } from "@popcue/movies";
import { createTmdbStandIn, inventFilm, tmdbToken } from "@popcue/movies/fixtures";
import { createExpoPush } from "@popcue/push";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDailyRun } from "../src/daily-run.ts";
import de from "../src/locales/de.json" with { type: "json" };
import en from "../src/locales/en.json" with { type: "json" };
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";
import { createExpoStandIn } from "./expo-stand-in.ts";
import { createSession, createUser } from "./session.ts";

// A run is about everyone in the database, so every test has one of its own.
let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  database = await createTestDatabase();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await database.drop();
});

type Dates = Record<string, string>;

const inGermany = { country: "DE", timeZone: "Europe/Berlin" };
const inUnitedStates = { country: "US", timeZone: "America/New_York" };

// A server, TMDB and Expo Push, with a clock that stands still until it is set.
function createWorld(start: string) {
  const { db } = database;
  let time = new Date(start);
  const now = () => time;

  const onTmdb: ReturnType<typeof inventFilm>[] = [];
  const tmdb = createTmdbStandIn(onTmdb);
  const unreadable = new Map<number, () => Promise<Response>>();
  const idOf = ({ pathname }: URL) => Number(pathname.split("/").at(-1));
  const films = createTmdbSource({
    token: tmdbToken,
    fetch: async (input, init) => {
      const fail = unreadable.get(idOf(new URL(input instanceof Request ? input.url : input)));
      return fail ? fail() : tmdb.fetch(input, init);
    },
  });
  const refusedTokens: string[] = [];
  const expo = createExpoStandIn({ refusedTokens });
  const app = createTestApp({ db, now, films, expo });
  const push = createExpoPush({ fetch: expo.fetch });
  const startServer = () => createDailyRun({ db, films, push, now });
  const run = startServer();

  return {
    expo,
    refusedTokens,
    startServer,
    setTime: (instant: string) => {
      time = new Date(instant);
    },
    runAt: async (instant: string) => {
      time = new Date(instant);
      await run();
    },
    // Sets the regular start of a film in each country.
    setDates: (id: number, dates: Dates, germanTitle?: string) => {
      const index = onTmdb.findIndex((known) => known.id === id);
      onTmdb.splice(
        index === -1 ? onTmdb.length : index,
        1,
        inventFilm({
          id,
          germanTitle,
          releases: Object.fromEntries(
            Object.entries(dates).map(([country, day]) => [country, [[day, 3]]]),
          ),
        }),
      );
    },
    failFor: (id: number, answer: () => Promise<Response>) => unreadable.set(id, answer),
    // Returns the films TMDB was asked for since the last time.
    takeRequests: () => tmdb.requests.splice(0).map(idOf).sort(),
    signIn: async (place: { country: string; timeZone: string }) => {
      const userId = await createUser(db);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      const cookie = await createSession(db, { userId, expiresAt });
      const send = async (method: string, path: string, body?: object) => {
        const response = await app.request(path, {
          method,
          headers: { cookie, "content-type": "application/json" },
          ...(body && { body: JSON.stringify(body) }),
        });
        expect(response.ok).toBe(true);
        return response;
      };
      await send("PATCH", "/api/settings", place);
      return {
        userId,
        // Signs in on another phone, or again on the one with this push token.
        addPhone: async (
          language: AppLanguage = "en",
          pushToken = `ExponentPushToken[${randomUUID()}]`,
        ) => {
          const headers = {
            cookie: await createSession(db, { userId, expiresAt }),
            "content-type": "application/json",
          };
          const register = async (token: string) => {
            const body = JSON.stringify({ pushToken: token, language });
            const response = await app.request("/api/devices/current", {
              method: "PUT",
              headers,
              body,
            });
            expect(response.ok).toBe(true);
          };
          await register(pushToken);
          return {
            pushToken,
            register,
            signOut: () =>
              app.request("/api/auth/sign-out", { method: "POST", headers, body: "{}" }),
          };
        },
        save: (id: number) => send("PUT", `/api/watchlist/${id}`),
        remove: (id: number) => send("DELETE", `/api/watchlist/${id}`),
        restore: (id: number) => send("POST", `/api/watchlist/${id}/restore`),
        markSeen: (id: number) => send("PUT", `/api/watchlist/${id}/seen`),
        setLeadTime: (leadTimeDays: number) => send("PATCH", "/api/settings", { leadTimeDays }),
        readDates: async () => {
          const query = new URLSearchParams({ language: "en", ...place });
          const response = await send("GET", `/api/watchlist?${query}`);
          const { films: saved } = watchlistResponseSchema.parse(await response.json());
          return Object.fromEntries(saved.map(({ id, releaseDate }) => [id, releaseDate]));
        },
      };
    },
  };
}

type World = ReturnType<typeof createWorld>;

async function readReminders() {
  const recorded = await database.db.select().from(notification).orderBy(notification.recordedAt);
  return recorded.map(({ userId, filmId, kind, releaseDate, recordedAt }) => ({
    userId,
    filmId,
    kind,
    releaseDate,
    recordedAt: recordedAt.toISOString(),
  }));
}

describe("the daily update", () => {
  it("reads each film once that has not started for everyone who saved it", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-03-04", US: "2027-03-05" });
    world.setDates(2, {});
    world.setDates(3, { DE: "2026-12-17", US: "2027-02-12" });
    world.setDates(4, { DE: "2026-12-17", US: "2026-12-18" });
    const [ada, grace] = [await world.signIn(inGermany), await world.signIn(inUnitedStates)];
    for (const id of [1, 2, 3, 4]) {
      await ada.save(id);
      await grace.save(id);
    }
    world.takeRequests();
    world.setDates(1, { DE: "2027-03-11", US: "2027-03-05" });
    world.setDates(2, { US: "2027-06-04" });

    await world.runAt("2027-01-11T05:00:00Z");

    expect(world.takeRequests()).toEqual([1, 2, 3]);
    expect(await ada.readDates()).toMatchObject({ 1: "2027-03-11", 2: null });
    expect(await grace.readDates()).toMatchObject({ 1: "2027-03-05", 2: "2027-06-04" });

    await world.runAt("2027-01-11T18:00:00Z");
    await world.startServer()();
    expect(world.takeRequests()).toEqual([]);

    await world.runAt("2027-01-12T05:00:00Z");
    expect(world.takeRequests()).toEqual([1, 2, 3]);
  });

  it("reads a film that has started for everyone again after a month", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2026-12-17", US: "2027-02-12" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    world.takeRequests();

    await world.runAt("2027-02-07T05:00:00Z");
    expect(world.takeRequests()).toEqual([]);

    await world.runAt("2027-02-11T05:00:00Z");
    await world.runAt("2027-02-12T05:00:00Z");
    expect(world.takeRequests()).toEqual([1]);
  });

  it.each([
    { problem: "TMDB does not answer", answer: () => Promise.reject(new TypeError("failed")) },
    {
      problem: "TMDB no longer has it",
      answer: async () => Response.json({ success: false }, { status: 404 }),
    },
  ])("goes on after a film that keeps its date because $problem", async ({ answer }) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-03-04" });
    world.setDates(2, { DE: "2027-03-04" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    world.setTime("2027-01-10T12:01:00Z");
    await ada.save(2);
    world.setDates(2, { DE: "2027-03-11" });
    world.failFor(1, answer);

    await world.runAt("2027-01-11T05:00:00Z");

    expect(await ada.readDates()).toEqual({ 1: "2027-03-04", 2: "2027-03-11" });
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0]?.[0])).toContain("film 1");
  });

  it("deletes a film before its data is six months old", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-12-16" });
    world.setDates(2, { DE: "2027-12-16" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.save(2);
    world.failFor(1, () => Promise.reject(new TypeError("failed")));

    await world.runAt("2027-07-01T05:00:00Z");
    expect(Object.keys(await ada.readDates())).toEqual(["1", "2"]);

    await world.runAt("2027-07-10T05:00:00Z");
    expect(Object.keys(await ada.readDates())).toEqual(["2"]);
    expect(await database.db.select({ id: film.id }).from(film)).toEqual([{ id: 2 }]);
  });

  it("deletes a film that nobody has saved any more, once that cannot be undone", async () => {
    const world = createWorld("2027-01-10T23:30:00Z");
    world.setDates(1, { DE: "2027-03-04" });
    world.setDates(2, { DE: "2027-03-04" });
    const [ada, grace] = [await world.signIn(inGermany), await world.signIn(inGermany)];
    await ada.save(1);
    await ada.save(2);
    await grace.save(2);
    await ada.remove(1);
    await ada.remove(2);

    await world.runAt("2027-01-11T00:00:00Z");
    await ada.restore(1);
    await ada.remove(1);
    await world.runAt("2027-01-12T00:00:00Z");

    expect(await database.db.select({ id: film.id }).from(film)).toEqual([{ id: 2 }]);
    expect(await ada.readDates()).toEqual({});
    expect(await grace.readDates()).toEqual({ 2: "2027-03-04" });
  });
});

describe("recording reminders", () => {
  it("happens for each user when it is 10:00 where they are", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-01-14", JP: "2027-01-14" });
    const ada = await world.signIn(inGermany);
    const grace = await world.signIn({ country: "JP", timeZone: "Asia/Tokyo" });
    await ada.save(1);
    await grace.save(1);

    for (const time of ["00:59", "01:00", "01:01", "08:59", "09:00", "09:01"]) {
      await world.runAt(`2027-01-14T${time}:00Z`);
    }

    const reminder = { filmId: 1, kind: "release_day", releaseDate: "2027-01-14" };
    expect(await readReminders()).toEqual([
      { ...reminder, userId: grace.userId, recordedAt: "2027-01-14T01:00:00.000Z" },
      { ...reminder, userId: ada.userId, recordedAt: "2027-01-14T09:00:00.000Z" },
    ]);
  });

  it.each([
    { timeZone: "Europe/Berlin", day: "2027-03-27", early: "08:59", due: "09:00" },
    { timeZone: "Europe/Berlin", day: "2027-03-28", early: "07:59", due: "08:00" },
    { timeZone: "Europe/Berlin", day: "2027-10-30", early: "07:59", due: "08:00" },
    { timeZone: "Europe/Berlin", day: "2027-10-31", early: "08:59", due: "09:00" },
    { timeZone: "Australia/Adelaide", day: "2027-01-14", early: "23:29", due: "23:30" },
    { timeZone: "Asia/Kathmandu", day: "2027-01-14", early: "04:14", due: "04:15" },
  ])("happens on $day in $timeZone at $due UTC", async ({ timeZone, day, early, due }) => {
    // Where the clock is far ahead of UTC, 10:00 is still on the day before there.
    const utcDay = due > "12:00" ? new Date(Date.parse(day) - 1).toISOString().slice(0, 10) : day;
    const world = createWorld(new Date(Date.parse(day) - 3 * 24 * 60 * 60 * 1000).toISOString());
    world.setDates(1, { DE: day });
    const ada = await world.signIn({ country: "DE", timeZone });
    await ada.save(1);

    await world.runAt(`${utcDay}T${early}:00Z`);
    expect(await readReminders()).toEqual([]);

    await world.runAt(`${utcDay}T${due}:00Z`);
    expect(await readReminders()).toMatchObject([{ kind: "release_day", releaseDate: day }]);
  });

  it("is made up for once on the same day when the server was off at 10:00", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    world.setDates(2, { DE: "2027-02-25" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.save(2);

    await world.runAt("2027-01-14T16:30:00Z");
    const reminder = { userId: ada.userId, kind: "lead_time" };
    const first = {
      ...reminder,
      filmId: 1,
      releaseDate: "2027-02-11",
      recordedAt: "2027-01-14T16:30:00.000Z",
    };
    expect(await readReminders()).toEqual([first]);

    await ada.setLeadTime(42);
    await world.runAt("2027-01-14T17:00:00Z");
    await world.startServer()();
    expect(await readReminders()).toEqual([first]);

    await world.runAt("2027-01-15T09:00:00Z");
    expect(await readReminders()).toEqual([
      first,
      {
        ...reminder,
        filmId: 2,
        releaseDate: "2027-02-25",
        recordedAt: "2027-01-15T09:00:00.000Z",
      },
    ]);
  });

  it("happens once when two runs overlap", async () => {
    const logged = vi.spyOn(console, "error");
    const world = createWorld("2027-01-10T12:00:00Z");
    const ids = [1, 2, 3];
    const users = [await world.signIn(inGermany), await world.signIn(inGermany)];
    for (const id of ids) {
      world.setDates(id, { DE: "2027-01-14" });
      await Promise.all(users.map((user) => user.save(id)));
    }

    world.setTime("2027-01-14T09:00:00Z");
    await Promise.all([world.startServer()(), world.startServer()()]);

    expect(await readReminders()).toHaveLength(users.length * ids.length);
    expect(logged).not.toHaveBeenCalled();
  });

  it("announces the dates that the update of the same day has found", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-06-03" });
    world.setDates(2, {});
    world.setDates(3, { DE: "2027-06-03", US: "2027-06-04" });
    const ada = await world.signIn(inGermany);
    for (const id of [1, 2, 3]) {
      await ada.save(id);
    }
    world.setDates(1, { DE: "2027-06-10" });
    world.setDates(2, { DE: "2027-07-01" });
    world.setDates(3, { DE: "2027-06-03", US: "2027-06-11" });

    await world.runAt("2027-01-11T12:00:00Z");
    await world.runAt("2027-01-12T12:00:00Z");

    const announcement = {
      userId: ada.userId,
      kind: "date_changed",
      recordedAt: "2027-01-11T12:00:00.000Z",
    };
    const reminders = await readReminders();
    expect(reminders.toSorted((a, b) => a.filmId - b.filmId)).toEqual([
      { ...announcement, filmId: 1, releaseDate: "2027-06-10" },
      { ...announcement, filmId: 2, releaseDate: "2027-07-01" },
    ]);
  });

  it("leaves out a film that was removed before", async () => {
    const world = createWorld("2027-01-14T08:30:00Z");
    world.setDates(1, { DE: "2027-01-14" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.remove(1);

    await world.runAt("2027-01-14T09:00:00Z");

    expect(await readReminders()).toEqual([]);
  });

  it("leaves out a film that was seen before", async () => {
    const world = createWorld("2027-01-14T08:30:00Z");
    world.setDates(1, { DE: "2027-01-14" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.markSeen(1);

    await world.runAt("2027-01-14T09:00:00Z");

    expect(await readReminders()).toEqual([]);
  });

  it("keeps an old date for six months at most, but never repeats a reminder", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-12-02" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);

    world.setDates(1, { DE: "2027-12-09" });
    await world.runAt("2027-01-11T12:00:00Z");
    world.setDates(1, { DE: "2027-12-16" });
    await world.runAt("2027-01-12T12:00:00Z");
    expect(await readReminders()).toMatchObject([
      { releaseDate: "2027-12-09" },
      { releaseDate: "2027-12-16" },
    ]);

    await world.runAt("2027-06-01T12:00:00Z");
    await world.runAt("2027-07-20T12:00:00Z");
    expect(await readReminders()).toMatchObject([
      { releaseDate: "2027-12-16", recordedAt: "2027-01-12T12:00:00.000Z" },
    ]);
  });
});

describe("sending reminders", () => {
  it("reaches every phone of the user once in the language of the app there", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" }, "Der Film");
    const [ada, grace] = [await world.signIn(inGermany), await world.signIn(inGermany)];
    await ada.save(1);
    const [phone, tablet] = [await ada.addPhone("en"), await ada.addPhone("de")];
    await grace.addPhone();

    for (const time of ["09:00", "09:01", "09:10", "09:16", "18:00"]) {
      await world.runAt(`2027-01-14T${time}:00Z`);
    }

    expect(world.expo.received).toHaveLength(2);
    expect(world.expo.received).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          to: phone.pushToken,
          title: "Film 1",
          body: en.reminder.leadTime.replace("{{timeLeft}}", "in 4 weeks"),
          data: { filmId: 1 },
        }),
        expect.objectContaining({
          to: tablet.pushToken,
          title: "Der Film",
          body: de.reminder.leadTime.replace("{{timeLeft}}", "in 4 Wochen"),
          data: { filmId: 1 },
        }),
      ]),
    );
  });

  it("announces a first and a changed date and the day of the release", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, {});
    world.setDates(2, { DE: "2027-06-03" });
    world.setDates(3, { DE: "2027-06-03" });
    world.setDates(4, { DE: "2027-01-11" });
    const ada = await world.signIn(inGermany);
    for (const id of [1, 2, 3, 4]) {
      await ada.save(id);
    }
    await ada.addPhone();
    world.setDates(1, { DE: "2027-06-17" });
    world.setDates(2, { DE: "2027-07-01" });
    world.setDates(3, { DE: "2028-01-06" });

    await world.runAt("2027-01-11T09:00:00Z");

    const bodies = world.expo.received.map(({ title, body }) => [title, body]);
    expect(Object.fromEntries(bodies)).toEqual({
      "Film 1": en.reminder.dateKnown.replace("{{date}}", "17 June"),
      "Film 2": en.reminder.dateChanged.replace("{{date}}", "1 July"),
      "Film 3": en.reminder.dateChanged.replace("{{date}}", "6 January 2028"),
      "Film 4": en.reminder.releaseDay,
    });
  });

  it("brings one notification per film, also for more than Expo takes at once", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    const ids = Array.from({ length: 101 }, (_, index) => index + 1);
    const ada = await world.signIn(inGermany);
    for (const id of ids) {
      world.setDates(id, { DE: "2027-01-14" });
      await ada.save(id);
    }
    await ada.addPhone();

    await world.runAt("2027-01-14T09:00:00Z");

    const titles = world.expo.received.map(({ title }) => title);
    expect(titles.toSorted()).toEqual(ids.map((id) => `Film ${id}`).toSorted());
  });

  it("goes only to the phones that a temporary failure has left out", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    const [phone, tablet] = [await ada.addPhone(), await ada.addPhone()];
    const takeRecipients = () => world.expo.received.splice(0).map(({ to }) => to);

    world.expo.setAvailable(false);
    await world.runAt("2027-01-14T09:00:00Z");
    expect(takeRecipients()).toEqual([]);

    world.expo.setAvailable(true);
    world.expo.reportedErrors.set(tablet.pushToken, "MessageRateExceeded");
    await world.runAt("2027-01-14T09:30:00Z");
    expect(takeRecipients().toSorted()).toEqual([phone.pushToken, tablet.pushToken].toSorted());

    for (const time of ["09:45", "09:46", "10:15", "10:30"]) {
      await world.runAt(`2027-01-14T${time}:00Z`);
      world.expo.reportedErrors.clear();
    }
    expect(takeRecipients()).toEqual([tablet.pushToken]);
    expect(logged.mock.calls.flat().map(String).join("\n")).not.toContain(tablet.pushToken);
  });

  it("happens once when two servers overlap", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.addPhone();
    world.expo.setAvailable(false);
    await world.runAt("2027-01-14T09:00:00Z");
    world.expo.setAvailable(true);

    world.setTime("2027-01-14T09:30:00Z");
    await Promise.all([world.startServer()(), world.startServer()()]);

    expect(world.expo.received).toHaveLength(1);
  });

  it("does not come again to a phone on which the user signs in again", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    const phone = await ada.addPhone();
    await world.runAt("2027-01-14T09:00:00Z");

    await phone.signOut();
    await ada.addPhone("en", phone.pushToken);
    await world.runAt("2027-01-14T10:00:00Z");

    expect(world.expo.received).toHaveLength(1);
  });

  it("is made up for on the next morning with the time that is left then", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.addPhone();
    world.expo.setAvailable(false);
    await world.runAt("2027-01-15T22:30:00Z");
    world.expo.setAvailable(true);

    await world.runAt("2027-01-16T00:30:00Z");
    expect(world.expo.received).toEqual([]);

    await world.runAt("2027-01-16T09:00:00Z");
    expect(world.expo.received.map(({ body }) => body)).toEqual([
      en.reminder.leadTime.replace("{{timeLeft}}", "in 26 days"),
    ]);
  });

  it("is given up when the user removes the film before it can be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.addPhone();
    world.expo.setAvailable(false);
    await world.runAt("2027-01-14T09:00:00Z");
    world.expo.setAvailable(true);

    await ada.remove(1);
    await world.runAt("2027-01-14T09:30:00Z");

    expect(world.expo.received).toEqual([]);
  });

  it("is given up when the user has seen the film before it can be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-01-14" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.addPhone();
    world.expo.setAvailable(false);
    await world.runAt("2027-01-14T09:00:00Z");
    world.expo.setAvailable(true);

    await ada.markSeen(1);
    await world.runAt("2027-01-14T09:30:00Z");

    expect(await readReminders()).toHaveLength(1);
    expect(world.expo.received).toEqual([]);
  });

  it("is given up when it is no longer true before it can be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-01-14" });
    world.setDates(2, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    await ada.save(2);
    await ada.addPhone();
    world.expo.setAvailable(false);
    await world.runAt("2027-01-14T09:00:00Z");
    world.expo.setAvailable(true);

    world.setDates(2, { DE: "2027-03-04" });
    await world.runAt("2027-01-15T09:00:00Z");

    expect(world.expo.received.map(({ title, body }) => [title, body])).toEqual([
      ["Film 2", en.reminder.dateChanged.replace("{{date}}", "4 March")],
    ]);
  });

  it.each([
    {
      source: "its report",
      refuse: ({ expo }: World, token: string) => {
        expo.reportedErrors.set(token, "DeviceNotRegistered");
      },
    },
    {
      source: "its answer",
      refuse: ({ refusedTokens }: World, token: string) => {
        refusedTokens.push(token);
      },
    },
  ])("removes a phone that Expo no longer knows according to $source", async ({ refuse }) => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    const [phone, tablet] = [await ada.addPhone(), await ada.addPhone()];
    refuse(world, phone.pushToken);
    await world.runAt("2027-01-14T09:00:00Z");
    await world.runAt("2027-01-14T09:15:00Z");
    world.expo.received.splice(0);

    await world.runAt("2027-02-11T09:00:00Z");

    expect(world.expo.received.map(({ to }) => to)).toEqual([tablet.pushToken]);
  });

  it("reaches a phone that has got another push token before the report", async () => {
    const world = createWorld("2027-01-10T12:00:00Z");
    world.setDates(1, { DE: "2027-02-11" });
    const ada = await world.signIn(inGermany);
    await ada.save(1);
    const phone = await ada.addPhone();
    world.expo.reportedErrors.set(phone.pushToken, "DeviceNotRegistered");
    await world.runAt("2027-01-14T09:00:00Z");
    world.expo.received.splice(0);

    const latestToken = `ExponentPushToken[${randomUUID()}]`;
    await phone.register(latestToken);
    await world.runAt("2027-01-14T09:15:00Z");
    await world.runAt("2027-01-14T09:16:00Z");

    expect(world.expo.received.map(({ to }) => to)).toEqual([latestToken]);
  });
});
