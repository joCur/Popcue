import { calendarDay, findReleaseDate } from "@popcue/core";
import {
  and,
  type Database,
  eq,
  film,
  inArray,
  isNull,
  lt,
  notExists,
  notification,
  settings,
  sql,
  watchlistEntry,
} from "@popcue/db";
import type { FilmSource } from "@popcue/movies";
import { storeFilm } from "./stored-films.ts";
import { restorableMs } from "./watchlist.ts";

const dayMs = 24 * 60 * 60 * 1000;
const monthMs = 30 * dayMs;
// TMDB's terms allow keeping its data for six months, and the shortest six months have 181 days.
const maxAgeMs = 180 * dayMs;

const earlier = (time: Date, ms: number) => new Date(time.getTime() - ms);

// Returns the ids of the saved films to read from TMDB today, those updated longest ago first. A film
// that has started for everyone who saved it hardly changes any more, so once a month is enough.
async function findFilmsToUpdate(db: Database, time: Date): Promise<number[]> {
  const today = calendarDay(time, "UTC");
  const saved = await db
    .selectDistinct({
      id: film.id,
      releases: film.releases,
      updatedAt: film.updatedAt,
      country: settings.country,
    })
    .from(watchlistEntry)
    .innerJoin(film, eq(film.id, watchlistEntry.filmId))
    .leftJoin(settings, eq(settings.userId, watchlistEntry.userId))
    .where(and(isNull(watchlistEntry.removedAt), lt(film.updatedAt, new Date(today))))
    .orderBy(film.updatedAt);
  const due = saved.filter(({ releases, updatedAt, country }) => {
    const releaseDate = country && findReleaseDate(releases[country] ?? [], today);
    return !releaseDate || releaseDate >= today || updatedAt <= earlier(time, monthMs);
  });
  return [...new Set(due.map(({ id }) => id))];
}

// Reads every saved film from TMDB whose dates can have changed. A film that cannot be read keeps
// what is stored about it.
export async function updateFilms(db: Database, films: FilmSource, now: () => Date): Promise<void> {
  for (const id of await findFilmsToUpdate(db, now())) {
    try {
      const found = await films.fetchFilm(id);
      if (!found) {
        throw new Error("TMDB no longer has it");
      }
      await db.transaction((transaction) => storeFilm(transaction, found, now()));
    } catch (error) {
      console.error(`Updating the film ${id} failed`, error);
    }
  }
}

// Deletes what nobody can restore any more and what TMDB's terms do not allow to keep.
export async function deleteOutdatedData(db: Database, time: Date): Promise<void> {
  const lastRestorable = earlier(time, restorableMs);
  const oldestAllowed = earlier(time, maxAgeMs);

  await db.delete(watchlistEntry).where(lt(watchlistEntry.removedAt, lastRestorable));

  const neverUpdated = await db
    .delete(watchlistEntry)
    .where(
      inArray(
        watchlistEntry.filmId,
        db.select({ id: film.id }).from(film).where(lt(film.updatedAt, oldestAllowed)),
      ),
    )
    .returning({ filmId: watchlistEntry.filmId });
  for (const filmId of new Set(neverUpdated.map((entry) => entry.filmId))) {
    console.error(`The film ${filmId} is deleted, because updating it has failed for six months`);
  }

  await db.delete(film).where(
    and(
      // Leaves out a film that somebody is saving at this moment.
      lt(film.updatedAt, lastRestorable),
      notExists(db.select().from(watchlistEntry).where(eq(watchlistEntry.filmId, film.id))),
    ),
  );

  // A date that TMDB still names is not an old one. Without its reminder, it would be announced again.
  await db.delete(notification).where(
    and(
      lt(notification.recordedAt, oldestAllowed),
      notExists(
        db
          .select()
          .from(film)
          .where(
            and(
              eq(film.id, notification.filmId),
              sql`${film.releases} -> ${notification.country} @> jsonb_build_array(jsonb_build_object('date', ${notification.releaseDate}))`,
            ),
          ),
      ),
    ),
  );
}
