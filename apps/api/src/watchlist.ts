import type { WatchlistError, WatchlistResponse } from "@popcue/contracts";
import {
  and,
  type Database,
  desc,
  eq,
  film,
  isNotNull,
  isNull,
  lt,
  watchlistEntry,
} from "@popcue/db";
import type { Film, FilmSource } from "@popcue/movies";
import { Hono } from "hono";
import { filmParam, filmQuery, releaseDateFor, reportFilmSourceError } from "./films.ts";
import type { SessionVariables } from "./session.ts";

// The app offers to undo a removal for a few seconds. The rest is for slow connections.
const restorableMs = 60 * 60 * 1000;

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

export function createWatchlistRoutes(db: Database, films: FilmSource, now: () => Date) {
  const entryOf = (userId: string, filmId: number) =>
    and(eq(watchlistEntry.userId, userId), eq(watchlistEntry.filmId, filmId));

  return new Hono<{ Variables: SessionVariables }>()
    .onError(reportFilmSourceError)
    .get("/", filmQuery, async (c) => {
      const { language, ...place } = c.req.valid("query");
      const saved = await db
        .select({
          id: film.id,
          titles: film.titles,
          releases: film.releases,
          poster: film.poster,
        })
        .from(watchlistEntry)
        .innerJoin(film, eq(film.id, watchlistEntry.filmId))
        .where(and(eq(watchlistEntry.userId, c.get("userId")), isNull(watchlistEntry.removedAt)))
        .orderBy(desc(watchlistEntry.savedAt));
      return c.json(
        {
          films: saved.map(({ id, titles, releases, poster }) => ({
            id,
            title: titles[language] ?? titles.en,
            releaseDate: releaseDateFor(place, { releases }, now()),
            poster,
          })),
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
      const stored = { ...toStoredFilm(found), updatedAt: now() };
      await db.transaction(async (transaction) => {
        await transaction
          .insert(film)
          .values({ id, ...stored })
          .onConflictDoUpdate({ target: film.id, set: stored });
        // Saving a film again is a new start. Only undoing its removal brings back the old entry.
        await transaction
          .delete(watchlistEntry)
          .where(and(entryOf(userId, id), isNotNull(watchlistEntry.removedAt)));
        await transaction
          .insert(watchlistEntry)
          .values({ userId, filmId: id, savedAt: now() })
          .onConflictDoNothing();
      });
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
