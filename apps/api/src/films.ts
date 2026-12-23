import {
  type FilmError,
  type FilmResponse,
  type FilmSearchResponse,
  filmRequestSchema,
  filmSearchRequestSchema,
} from "@popcue/contracts";
import { calendarDay, findReleaseDate } from "@popcue/core";
import { type Film, type FilmSource, FilmSourceError, filmText, filmTrailer } from "@popcue/movies";
import { Hono } from "hono";
import { validator } from "hono/validator";
import { z } from "zod";

const filmId = z.object({ id: z.coerce.number().pipe(z.int().positive()) });

const filmParam = validator("param", (value, c) => {
  const { data } = filmId.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

const filmQuery = validator("query", (value, c) => {
  const { data } = filmRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

const searchQuery = validator("query", (value, c) => {
  const { data } = filmSearchRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

export function createFilmRoutes(films: FilmSource, now: () => Date) {
  const releaseDateIn = (film: Film, country: string | undefined, timeZone: string) =>
    country ? findReleaseDate(film.releases[country] ?? [], calendarDay(now(), timeZone)) : null;

  return new Hono()
    .onError((error, c) => {
      if (error instanceof FilmSourceError) {
        console.error(error);
        return c.json({ error: "film_source_failed" } satisfies FilmError, 502);
      }
      throw error;
    })
    .get("/", searchQuery, async (c) => {
      const { query, language, country, timeZone } = c.req.valid("query");
      const ids = await films.searchFilms(query, language);
      // The dates in TMDB's search results are unreliable, so each film is read by itself.
      const found = await Promise.all(ids.map((id) => films.fetchFilm(id)));
      return c.json(
        {
          films: found
            // A search can still find a film for a while after TMDB has removed it.
            .filter((film) => film !== undefined)
            .map((film) => ({
              id: film.id,
              title: filmText(film, language).title,
              releaseDate: releaseDateIn(film, country, timeZone),
              year: film.year,
              poster: film.poster && { url: film.poster.url, color: film.poster.color },
            })),
        } satisfies FilmSearchResponse,
        200,
      );
    })
    .get("/:id", filmParam, filmQuery, async (c) => {
      const { id } = c.req.valid("param");
      const { language, country, timeZone } = c.req.valid("query");
      const film = await films.fetchFilm(id);
      if (!film) {
        return c.json({ error: "film_not_found" } satisfies FilmError, 404);
      }
      const { poster, runtime, genres } = film;
      const youtubeId = filmTrailer(film, language);
      return c.json(
        {
          id,
          ...filmText(film, language),
          releaseDate: releaseDateIn(film, country, timeZone),
          poster: poster && { url: poster.largeUrl, color: poster.color },
          runtime,
          genres,
          trailer: youtubeId === null ? null : { youtubeId },
        } satisfies FilmResponse,
        200,
      );
    });
}
