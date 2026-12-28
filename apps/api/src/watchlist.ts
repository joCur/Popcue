import {
  seenFilmUpdateSchema,
  type WatchlistError,
  type WatchlistFilm,
  type WatchlistResponse,
  watchlistUpdateSchema,
} from "@popcue/contracts";
import { calendarDay, countsAsSavedSince, findLatestStart, findStart } from "@popcue/core";
import {
  and,
  type Database,
  desc,
  eq,
  film,
  isNotNull,
  isNull,
  lt,
  or,
  settings,
  sql,
  watchlistEntry,
} from "@popcue/db";
import type { FilmSource } from "@popcue/movies";
import { Hono } from "hono";
import { validator } from "hono/validator";
import { filmParam, filmQuery, releaseDateFor, reportFilmSourceError } from "./films.ts";
import type { SessionVariables } from "./session.ts";
import { storeFilm } from "./stored-films.ts";

// The app offers to undo a removal for a few seconds. The rest is for slow connections.
export const restorableMs = 60 * 60 * 1000;

const watchlistUpdate = validator("json", (value, c) => {
  const { data } = watchlistUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies WatchlistError, 400);
});

const seenFilmUpdate = validator("json", (value, c) => {
  const { data } = seenFilmUpdateSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies WatchlistError, 400);
});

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
  const entryOnWatchlist = (userId: string, filmId: number) =>
    and(entryOf(userId, filmId), isNull(watchlistEntry.removedAt), isNull(watchlistEntry.seenAt));

  // Moves a film between the watchlist and the seen ones. Tells whether the user has saved it at all.
  async function setSeenAt(userId: string, filmId: number, seenAt: Date | null): Promise<boolean> {
    // A film that was marked before keeps its place among the seen ones.
    const firstSeenAt =
      seenAt &&
      sql`coalesce(${watchlistEntry.seenAt}, ${sql.param(seenAt, watchlistEntry.seenAt)})`;
    const updated = await db
      .update(watchlistEntry)
      // The year belongs to the mark and goes with it.
      .set({ seenAt: firstSeenAt, ...(seenAt === null && { seenYear: null }) })
      .where(and(entryOf(userId, filmId), isNull(watchlistEntry.removedAt)))
      .returning({ filmId: watchlistEntry.filmId });
    return updated.length > 0;
  }

  return new Hono<{ Variables: SessionVariables }>()
    .onError(reportFilmSourceError)
    .get("/", filmQuery, async (c) => {
      const { language, country, timeZone } = c.req.valid("query");
      const time = now();
      const saved = await db
        .select({
          film,
          savedAt: watchlistEntry.savedAt,
          seenAt: watchlistEntry.seenAt,
          seenYear: watchlistEntry.seenYear,
          rating: watchlistEntry.rating,
          note: watchlistEntry.note,
          leadTimeDays: watchlistEntry.leadTimeDays,
          movedAt: settings.countryChangedAt,
        })
        .from(watchlistEntry)
        .innerJoin(film, eq(film.id, watchlistEntry.filmId))
        .leftJoin(settings, eq(settings.userId, watchlistEntry.userId))
        .where(and(eq(watchlistEntry.userId, c.get("userId")), isNull(watchlistEntry.removedAt)))
        .orderBy(desc(watchlistEntry.seenAt), desc(watchlistEntry.savedAt));
      return c.json(
        {
          films: saved
            .filter(({ seenAt }) => seenAt === null)
            .map(({ film: { id, titles, poster, ...dates }, savedAt, leadTimeDays, movedAt }) => {
              const since = countsAsSavedSince(savedAt, movedAt);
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
          seen: saved
            .flatMap(
              ({ film: { id, titles, releases, poster }, seenAt, seenYear, rating, note }) =>
                seenAt === null
                  ? []
                  : {
                      id,
                      title: titles[language] ?? titles.en,
                      releaseDate: country
                        ? findLatestStart(releases[country] ?? [], calendarDay(time, timeZone))
                        : null,
                      poster,
                      seenYear: seenYear ?? Number.parseInt(calendarDay(seenAt, timeZone), 10),
                      rating,
                      note,
                    },
            )
            .toSorted((a, b) => b.seenYear - a.seenYear),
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
      await db.transaction(async (transaction) => {
        await storeFilm(transaction, found, time);
        // Saving a film again is a new start. Only undoing brings back the old entry. An app version that
        // does not know seen films offers to save them.
        const [former] = await transaction
          .delete(watchlistEntry)
          .where(
            and(
              entryOf(userId, id),
              or(isNotNull(watchlistEntry.removedAt), isNotNull(watchlistEntry.seenAt)),
            ),
          )
          .returning({
            removedAt: watchlistEntry.removedAt,
            rating: watchlistEntry.rating,
            note: watchlistEntry.note,
          });
        // Nobody has asked to delete what they wrote about a film that was not removed.
        const kept = former?.removedAt === null && { rating: former.rating, note: former.note };
        await transaction
          .insert(watchlistEntry)
          .values({ userId, filmId: id, savedAt: time, ...kept })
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
        .where(entryOnWatchlist(c.get("userId"), id))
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
      // A device whose list is out of date must not delete a film that was marked as seen elsewhere.
      await db.update(watchlistEntry).set({ removedAt }).where(entryOnWatchlist(userId, id));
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
    })
    .put("/:id/seen", filmParam, async (c) => {
      if (!(await setSeenAt(c.get("userId"), c.req.valid("param").id, now()))) {
        return c.json({ error: "film_not_saved" } satisfies WatchlistError, 404);
      }
      return c.body(null, 204);
    })
    .patch("/:id/seen", filmParam, seenFilmUpdate, async (c) => {
      const { id } = c.req.valid("param");
      // Also for a film that is back on the watchlist, because a note can arrive after that.
      const updated = await db
        .update(watchlistEntry)
        .set(c.req.valid("json"))
        .where(and(entryOf(c.get("userId"), id), isNull(watchlistEntry.removedAt)))
        .returning({ filmId: watchlistEntry.filmId });
      if (updated.length === 0) {
        return c.json({ error: "film_not_saved" } satisfies WatchlistError, 404);
      }
      return c.body(null, 204);
    })
    .delete("/:id/seen", filmParam, async (c) => {
      if (!(await setSeenAt(c.get("userId"), c.req.valid("param").id, null))) {
        return c.json({ error: "film_not_saved" } satisfies WatchlistError, 404);
      }
      return c.body(null, 204);
    });
}
