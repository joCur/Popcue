import { type FilmError, type FilmResponse, filmRequestSchema } from "@popcue/contracts";
import { calendarDay, findReleaseDate } from "@popcue/core";
import { type FilmSource, FilmSourceError, filmText } from "@popcue/movies";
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

export function createFilmRoutes(films: FilmSource, now: () => Date) {
  return new Hono().get("/:id", filmParam, filmQuery, async (c) => {
    const { id } = c.req.valid("param");
    const { language, country, timeZone } = c.req.valid("query");
    try {
      const film = await films.fetchFilm(id);
      if (!film) {
        return c.json({ error: "film_not_found" } satisfies FilmError, 404);
      }
      return c.json(
        {
          id: film.id,
          ...filmText(film, language),
          releaseDate: findReleaseDate(film.releases[country] ?? [], calendarDay(now(), timeZone)),
          poster: film.poster,
        } satisfies FilmResponse,
        200,
      );
    } catch (error) {
      if (error instanceof FilmSourceError) {
        console.error(error);
        return c.json({ error: "film_source_failed" } satisfies FilmError, 502);
      }
      throw error;
    }
  });
}
