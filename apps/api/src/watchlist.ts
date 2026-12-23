import {
  type WatchlistError,
  type WatchlistFilm,
  type WatchlistResponse,
  watchlistUpdateSchema,
} from "@popcue/contracts";
import { calendarDay, findPastStart, findReleaseDate } from "@popcue/core";
import {
  and,
  type Database,
  desc,
  eq,
  film,
  isNotNull,
  isNull,
  lt,
  settings,
  watchlistEntry,
} from "@popcue/db";
import type { Film, FilmSource } from "@popcue/movies";
import { Hono } from "hono";
import { validator } from "hono/validator";
import { filmParam, filmQuery, releaseDateFor, reportFilmSourceError } from "./films.ts";
import type { SessionVariables } from "./session.ts";

// The app offers to undo a removal for a few seconds. The rest is for slow connections.
const restorableMs = 60 * 60 * 1000;

const watchlistUpdate = validator("json", (value, c) => {
  const { data } = watchlistUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies WatchlistError, 400);
});

function toStoredFilm({ texts: { en, ...translations }, releases, poster }: Film) {
  return {
    titles: {
      ...Object.fromEntries(
        Object.entries(translations).map(([language, { title }]) => [language, title]),
      ),
      en: en.title,
    },
    releases,
    poster: poster && { url: poster.url, color: poster.color },
  };
}

type StoredFilm = typeof film.$inferSelect;

// Returns by country since when the return of a film to cinemas is known, once the release dates in
// `after` replace the stored ones.
function updateReturns(
  before: Pick<StoredFilm, "releases" | "returnKnownSince">,
  after: Pick<StoredFilm, "releases">,
  time: Date,
): StoredFilm["returnKnownSince"] {
  // The day can differ where a user is. That changes nothing, because a film is out for everyone who
  // had saved it by the day it started, whatever this says.
  const today = calendarDay(time, "UTC");
  const returning = Object.entries(after.releases).filter(([country, releases]) => {
    const dateBefore = findReleaseDate(before.releases[country] ?? [], today);
    const dateAfter = findReleaseDate(releases, today);
    return dateBefore !== null && dateBefore < today && dateAfter !== null && dateAfter >= today;
  });
  return {
    ...before.returnKnownSince,
    ...Object.fromEntries(returning.map(([country]) => [country, time.toISOString()])),
  };
}

// Returns the day a film started for a user, or null while they are waiting for it.
function findStart(
  { releases, returnKnownSince }: Pick<StoredFilm, "releases" | "returnKnownSince">,
  { country, timeZone, since }: { country: string; timeZone: string; since: Date },
  time: Date,
): string | null {
  const returnKnown = returnKnownSince[country];
  return findPastStart(releases[country] ?? [], {
    today: calendarDay(time, timeZone),
    savedOn: calendarDay(since, timeZone),
    hadStarted: returnKnown !== undefined && since < new Date(returnKnown),
  });
}

// Orders calendar days, with a missing one last.
function compareDays(a: string | null, b: string | null): number {
  if (a === b) {
    return 0;
  }
  return a === null || (b !== null && a > b) ? 1 : -1;
}

function compareFilms(a: WatchlistFilm, b: WatchlistFilm): number {
  if (a.isOut !== b.isOut) {
    return a.isOut ? 1 : -1;
  }
  return a.isOut
    ? compareDays(b.releaseDate, a.releaseDate)
    : compareDays(a.releaseDate, b.releaseDate);
}

export function createWatchlistRoutes(db: Database, films: FilmSource, now: () => Date) {
  const entryOf = (userId: string, filmId: number) =>
    and(eq(watchlistEntry.userId, userId), eq(watchlistEntry.filmId, filmId));

  return new Hono<{ Variables: SessionVariables }>()
    .onError(reportFilmSourceError)
    .get("/", filmQuery, async (c) => {
      const { language, country, timeZone } = c.req.valid("query");
      const time = now();
      const saved = await db
        .select({
          film,
          savedAt: watchlistEntry.savedAt,
          leadTimeDays: watchlistEntry.leadTimeDays,
          movedAt: settings.countryChangedAt,
        })
        .from(watchlistEntry)
        .innerJoin(film, eq(film.id, watchlistEntry.filmId))
        .leftJoin(settings, eq(settings.userId, watchlistEntry.userId))
        .where(and(eq(watchlistEntry.userId, c.get("userId")), isNull(watchlistEntry.removedAt)))
        .orderBy(desc(watchlistEntry.savedAt));
      return c.json(
        {
          films: saved
            .map(({ film: { id, titles, poster, ...dates }, savedAt, leadTimeDays, movedAt }) => {
              // After a change of country, every film counts as if it had just been saved.
              const since = movedAt && movedAt > savedAt ? movedAt : savedAt;
              const startedOn = country
                ? findStart(dates, { country, timeZone, since }, time)
                : null;
              return {
                id,
                title: titles[language] ?? titles.en,
                releaseDate: startedOn ?? releaseDateFor({ country, timeZone }, dates, time),
                isOut: startedOn !== null,
                leadTimeDays,
                poster,
              };
            })
            .toSorted(compareFilms),
        } satisfies WatchlistResponse,
        200,
      );
    })
    .put("/:id", filmParam, async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("userId");
      const found = await films.fetchFilm(id);
      if (!found) {
        return c.json({ error: "film_not_found" } satisfies WatchlistError, 404);
      }
      const time = now();
      const stored = { ...toStoredFilm(found), updatedAt: time };
      await db.transaction(async (transaction) => {
        const [before] = await transaction.select().from(film).where(eq(film.id, id)).for("update");
        await transaction
          .insert(film)
          .values({ id, ...stored })
          .onConflictDoUpdate({
            target: film.id,
            set: {
              ...stored,
              ...(before && { returnKnownSince: updateReturns(before, stored, time) }),
            },
          });
        // Saving a film again is a new start. Only undoing its removal brings back the old entry.
        await transaction
          .delete(watchlistEntry)
          .where(and(entryOf(userId, id), isNotNull(watchlistEntry.removedAt)));
        await transaction
          .insert(watchlistEntry)
          .values({ userId, filmId: id, savedAt: time })
          .onConflictDoNothing();
      });
      return c.body(null, 204);
    })
    .patch("/:id", filmParam, watchlistUpdate, async (c) => {
      const { id } = c.req.valid("param");
      const { leadTimeDays } = c.req.valid("json");
      const updated = await db
        .update(watchlistEntry)
        .set({ leadTimeDays })
        .where(and(entryOf(c.get("userId"), id), isNull(watchlistEntry.removedAt)))
        .returning({ filmId: watchlistEntry.filmId });
      if (updated.length === 0) {
        return c.json({ error: "film_not_saved" } satisfies WatchlistError, 404);
      }
      return c.body(null, 204);
    })
    .delete("/:id", filmParam, async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("userId");
      const removedAt = now();
      await db
        .update(watchlistEntry)
        .set({ removedAt })
        .where(and(entryOf(userId, id), isNull(watchlistEntry.removedAt)));
      await db
        .delete(watchlistEntry)
        .where(
          and(
            eq(watchlistEntry.userId, userId),
            lt(watchlistEntry.removedAt, new Date(removedAt.getTime() - restorableMs)),
          ),
        );
      return c.body(null, 204);
    })
    .post("/:id/restore", filmParam, async (c) => {
      const { id } = c.req.valid("param");
      const restored = await db
        .update(watchlistEntry)
        .set({ removedAt: null })
        .where(entryOf(c.get("userId"), id))
        .returning({ filmId: watchlistEntry.filmId });
      if (restored.length === 0) {
        return c.json({ error: "nothing_to_restore" } satisfies WatchlistError, 404);
      }
      return c.body(null, 204);
    });
}
