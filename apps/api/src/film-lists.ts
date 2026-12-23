import {
  anticipatedFilmsRequestSchema,
  type BrowsableFilm,
  type FilmError,
  type FilmListResponse,
  type GenresResponse,
  genresRequestSchema,
  recentFilmsRequestSchema,
  trendingFilmsRequestSchema,
  upcomingFilmsRequestSchema,
} from "@popcue/contracts";
import { addDays, calendarDay } from "@popcue/core";
import type { CinemaStarts, FilmSource } from "@popcue/movies";
import { Hono } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { readListedFilms, reportFilmSourceError, toFoundFilm, type Viewer } from "./films.ts";

// How many days count as recent, today included.
const recentDays = 7;

// With fewer films there is nothing to browse.
const minFilmsOfGenre = 3;

// How many days of upcoming films to ask for at once, from many to few, because some weeks have more
// films than some years. Null stands for all days to come.
const upcomingSpans = [null, 112, 28, 7];

interface Person extends Viewer {
  country: string;
}

function listQuery<Schema extends z.ZodType>(schema: Schema) {
  return validator("query", (value, c) => {
    const { data } = schema.safeParse(value);
    return data ?? c.json({ error: "invalid_request" } satisfies FilmError, 400);
  });
}

const readPage = (cursor = "1") => Number(cursor);
const pageCursor = (page: number | null) => (page === null ? null : String(page));

// Public like the films themselves, so that people can browse before they sign in.
export function createFilmListRoutes(films: FilmSource, now: () => Date) {
  const todayFor = ({ timeZone }: Pick<Person, "timeZone">) => calendarDay(now(), timeZone);

  async function readFilms(ids: number[], person: Viewer): Promise<BrowsableFilm[]> {
    const listed = await readListedFilms(films, ids);
    return listed.map((film) => ({
      ...toFoundFilm(film, person, now()),
      isPopular: film.isPopular,
    }));
  }

  // TMDB also lists a film for a day that does not count, such as that of a limited release after the
  // regular one. So the date of the film itself decides.
  async function readStarts(
    ids: number[],
    { from, until }: CinemaStarts,
    person: Person,
  ): Promise<BrowsableFilm[]> {
    const listed = await readFilms(ids, person);
    return listed.filter(
      ({ releaseDate }) =>
        releaseDate !== null && releaseDate >= from && (until === null || releaseDate <= until),
    );
  }

  async function readPopularStarts(
    starts: Omit<CinemaStarts, "country">,
    page: number,
    person: Person,
  ): Promise<FilmListResponse> {
    const inCountry = { ...starts, country: person.country };
    const { ids, nextPage } = await films.listCinemaStarts(inCountry, page);
    return { films: await readStarts(ids, inCountry, person), next: pageCursor(nextPage) };
  }

  async function readDays(after: string, days: number | null, person: Person) {
    const starts: CinemaStarts = {
      country: person.country,
      from: addDays(after, 1),
      until: days === null ? null : addDays(after, days),
      genre: null,
    };
    return { starts, firstPage: await films.listCinemaStarts(starts, 1) };
  }

  // Returns the next films in the order of their dates. TMDB offers no such order for a country, so
  // this takes as many whole days as fit on one of its pages, or a single day with all its pages.
  async function readNextStarts(after: string, person: Person): Promise<FilmListResponse> {
    const spans = await Promise.all(upcomingSpans.map((days) => readDays(after, days, person)));
    const { starts, firstPage } =
      spans.find((span) => span.firstPage.nextPage === null) ?? (await readDays(after, 1, person));
    const ids = new Set(firstPage.ids);
    for (let page = firstPage.nextPage; page !== null; ) {
      const following = await films.listCinemaStarts(starts, page);
      for (const id of following.ids) {
        ids.add(id);
      }
      page = following.nextPage;
    }

    const listed = await readStarts([...ids], starts, person);
    // An empty answer would look like the end of the list.
    return listed.length === 0 && starts.until !== null
      ? readNextStarts(starts.until, person)
      : {
          films: listed.toSorted((a, b) =>
            String(a.releaseDate).localeCompare(String(b.releaseDate)),
          ),
          next: starts.until,
        };
  }

  return new Hono()
    .onError(reportFilmSourceError)
    .get("/anticipated", listQuery(anticipatedFilmsRequestSchema), async (c) => {
      const { cursor, genre, ...person } = c.req.valid("query");
      const starts = {
        from: addDays(todayFor(person), 1),
        until: null,
        genre: genre ? Number(genre) : null,
      };
      return c.json(await readPopularStarts(starts, readPage(cursor), person), 200);
    })
    .get("/recent", listQuery(recentFilmsRequestSchema), async (c) => {
      const { cursor, ...person } = c.req.valid("query");
      const today = todayFor(person);
      const starts = { from: addDays(today, 1 - recentDays), until: today, genre: null };
      return c.json(await readPopularStarts(starts, readPage(cursor), person), 200);
    })
    .get("/upcoming", listQuery(upcomingFilmsRequestSchema), async (c) => {
      const { cursor, ...person } = c.req.valid("query");
      const today = todayFor(person);
      // Time has passed since the answer before, so its day can be over.
      const after = cursor && cursor > today ? cursor : today;
      return c.json(await readNextStarts(after, person), 200);
    })
    .get("/trending", listQuery(trendingFilmsRequestSchema), async (c) => {
      const { cursor, ...person } = c.req.valid("query");
      const { ids, nextPage } = await films.listTrendingFilms(readPage(cursor));
      return c.json(
        {
          films: await readFilms(ids, person),
          next: pageCursor(nextPage),
        } satisfies FilmListResponse,
        200,
      );
    })
    .get("/genres", listQuery(genresRequestSchema), async (c) => {
      const { country, timeZone } = c.req.valid("query");
      const from = addDays(todayFor({ timeZone }), 1);
      const genres = await Promise.all(
        (await films.fetchGenres()).map(async (genre) => {
          const starts = { country, from, until: null, genre: genre.id };
          const { ids } = await films.listCinemaStarts(starts, 1);
          return ids.length < minFilmsOfGenre ? [] : [genre];
        }),
      );
      return c.json({ genres: genres.flat() } satisfies GenresResponse, 200);
    });
}
