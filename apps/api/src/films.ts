import {
  type FilmError,
  type FilmResponse,
  type FilmSearchResponse,
  type FoundFilm,
  filmDetailsRequestSchema,
  filmRequestSchema,
  filmSearchRequestSchema,
} from "@popcue/contracts";
import { calendarDay, findReleaseDate } from "@popcue/core";
import { type Film, type FilmSource, FilmSourceError, filmText, filmTrailer } from "@popcue/movies";
import { type ErrorHandler, Hono } from "hono";
import { validator } from "hono/validator";
import { z } from "zod";

const filmId = z.object({ id: z.coerce.number().pipe(z.int32().positive()) });

export const filmParam = validator("param", (value, c) => {
  const { data } = filmId.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

export const filmQuery = validator("query", (value, c) => {
  const { data } = filmRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

const filmDetailsQuery = validator("query", (value, c) => {
  const { data } = filmDetailsRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

const searchQuery = validator("query", (value, c) => {
  const { data } = filmSearchRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
});

export const reportFilmSourceError: ErrorHandler = (error, c) => {
  if (error instanceof FilmSourceError) {
    console.error(error);
    return c.json({ error: "film_source_failed" } satisfies FilmError, 502);
  }
  throw error;
};

interface Place {
  // Undefined while the app does not know it.
  country?: string | undefined;
  timeZone: string;
}

export interface Viewer extends Place {
  language: string;
}

// Returns the release date that counts for a person, or null while their country is not known.
export function releaseDateFor(
  { country, timeZone }: Place,
  { releases }: Pick<Film, "releases">,
  now: Date,
): string | null {
  return country ? findReleaseDate(releases[country] ?? [], calendarDay(now, timeZone)) : null;
}

// Reads the films of a list from TMDB. The dates in the list itself are unreliable, so each film is read
// by itself.
export async function readListedFilms(films: FilmSource, ids: number[]): Promise<Film[]> {
  const found = await Promise.all(ids.map((id) => films.fetchFilm(id)));
  // A list can still contain a film for a while after TMDB has removed it.
  return found.filter((film) => film !== undefined);
}

// Returns what a list says about a film to a person.
export function toFoundFilm(film: Film, { language, ...place }: Viewer, now: Date): FoundFilm {
  return {
    id: film.id,
    title: filmText(film, language).title,
    releaseDate: releaseDateFor(place, film, now),
    year: film.year,
    poster: film.poster && { url: film.poster.url, color: film.poster.color },
  };
}

export function createFilmRoutes(films: FilmSource, now: () => Date) {
  return new Hono()
    .onError(reportFilmSourceError)
    .get("/", searchQuery, async (c) => {
      const { query, ...person } = c.req.valid("query");
      const ids = await films.searchFilms(query, person.language);
      const found = await readListedFilms(films, ids);
      return c.json(
        {
          films: found.map((film) => toFoundFilm(film, person, now())),
        } satisfies FilmSearchResponse,
        200,
      );
    })
    .get("/:id", filmParam, filmDetailsQuery, async (c) => {
      const { id } = c.req.valid("param");
      const { language, trailerLanguage, ...place } = c.req.valid("query");
      const film = await films.fetchFilm(id);
      if (!film) {
        return c.json({ error: "film_not_found" } satisfies FilmError, 404);
      }
      const { poster, runtime, genres, cast } = film;
      const youtubeId = filmTrailer(film, language, trailerLanguage);
      return c.json(
        {
          id,
          ...filmText(film, language),
          releaseDate: releaseDateFor(place, film, now()),
          poster: poster && { url: poster.largeUrl, color: poster.color },
          runtime,
          genres,
          trailer: youtubeId === null ? null : { youtubeId },
          cast,
        } satisfies FilmResponse,
        200,
      );
    });
}
