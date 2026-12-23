import { type Actor, appLanguages, countryCodeSchema, type ReleaseType } from "@popcue/contracts";
import { z } from "zod";
import {
  type Film,
  type FilmPage,
  type FilmPoster,
  type FilmSource,
  FilmSourceError,
} from "./film-source.ts";
import { findMainColor } from "./poster-color.ts";

const apiUrl = "https://api.themoviedb.org";
const pictureUrl = "https://image.tmdb.org/t/p";

// Large enough for the poster in a list on a sharp screen.
const shownWidth = "w342";
// Large enough for the poster on the page of a film.
const largeWidth = "w780";
// TMDB's size below is too coarse for a sharp screen.
const photoHeight = "h632";
// The smallest TMDB offers. The colour does not need more.
const readWidth = "w92";

const maxPosterColors = 5000;

// Many films name dozens of actors, down to the smallest parts.
const maxActors = 12;

// About one in six of the films to come in a country reaches it.
const minPopularity = 5;

// TMDB writes it behind the role.
const voiceNote = / *\(voice\)/i;

const releaseTypes: Record<1 | 2 | 3 | 4 | 5 | 6, ReleaseType> = {
  1: "premiere",
  2: "limited",
  3: "theatrical",
  4: "digital",
  5: "physical",
  6: "tv",
};

const genreSchema = z.object({ id: z.number().int(), name: z.string().min(1) });

// Only the fields the mapping reads, so that additions on TMDB's side do not break it.
const filmSchema = z.object({
  id: z.number().int(),
  // In the requested language, or the original title where TMDB has none.
  title: z.string().min(1),
  original_title: z.string().min(1),
  original_language: z.string().min(1),
  overview: z.string(),
  poster_path: z.string().startsWith("/").nullable(),
  // Without an upper limit. It changes every day.
  popularity: z.number().nonnegative(),
  // In minutes, and 0 while it is not known.
  runtime: z.number().int().nonnegative().nullable(),
  // Named in the requested language.
  genres: z.array(genreSchema),
  // The first one in any country, and empty while none is known.
  release_date: z.union([z.iso.date(), z.literal("")]),
  release_dates: z.object({
    results: z.array(
      z.object({
        iso_3166_1: z.string(),
        release_dates: z.array(
          z.object({ type: z.literal([1, 2, 3, 4, 5, 6]), release_date: z.iso.datetime() }),
        ),
      }),
    ),
  }),
  translations: z.object({
    translations: z.array(
      z.object({
        iso_639_1: z.string(),
        iso_3166_1: z.string(),
        data: z.object({ title: z.string(), overview: z.string() }),
      }),
    ),
  }),
  credits: z.object({
    // In the order of the credits.
    cast: z.array(
      z.object({
        id: z.number().int(),
        name: z.string().min(1),
        // In English, and empty while it is not known.
        character: z.string(),
        profile_path: z.string().startsWith("/").nullable(),
      }),
    ),
  }),
  videos: z.object({
    results: z.array(
      z.object({
        iso_639_1: z.string(),
        // The id on the site.
        key: z.string().min(1),
        site: z.string(),
        // Trailer, Teaser, Clip and others.
        type: z.string(),
        // Whether the studio or the distributor published it.
        official: z.boolean(),
        published_at: z.iso.datetime(),
      }),
    ),
  }),
});

type TmdbFilm = z.infer<typeof filmSchema>;

// The release date next to each film is left out on purpose. Without a release in the requested
// country, TMDB fills in the one of another country and does not say so.
const searchSchema = z.object({ results: z.array(z.object({ id: z.number().int() })) });

const filmPageSchema = searchSchema.extend({ total_pages: z.number().int().nonnegative() });

const genresSchema = z.object({ genres: z.array(genreSchema) });

const countriesSchema = z.array(
  z.object({
    iso_3166_1: countryCodeSchema,
    // The name in the requested language, despite what TMDB calls it.
    native_name: z.string().min(1),
  }),
);

function toTexts(film: TmdbFilm): Film["texts"] {
  // A language can have translations for several countries. The country with the same code as the
  // language wins by coming last, because the others often hold no more than a title.
  const translations = film.translations.translations
    .filter(({ data }) => data.title || data.overview)
    .map((translation) => ({
      ...translation,
      isMain: translation.iso_3166_1 === translation.iso_639_1.toUpperCase(),
    }))
    .toSorted((a, b) => Number(a.isMain) - Number(b.isMain));

  return {
    [film.original_language]: { title: film.original_title, description: null },
    ...Object.fromEntries(
      translations.map(({ iso_639_1: language, data }) => [
        language,
        {
          // TMDB leaves the title of a translation empty where it is the same as the original one.
          title:
            language === film.original_language
              ? film.original_title
              : data.title || film.original_title,
          description: data.overview || null,
        },
      ]),
    ),
    // The film was requested in English.
    en: { title: film.title, description: film.overview || null },
  };
}

function toReleases(film: TmdbFilm): Film["releases"] {
  return Object.fromEntries(
    film.release_dates.results.map(({ iso_3166_1: country, release_dates: releases }) => [
      country,
      releases.map(({ type, release_date: date }) => ({
        type: releaseTypes[type],
        // TMDB means a calendar day and writes it as midnight UTC.
        date: date.slice(0, "YYYY-MM-DD".length),
      })),
    ]),
  );
}

function toTrailers(film: TmdbFilm): Film["trailers"] {
  // Studios publish several trailers on the way to the release, and the last one shows most. It wins
  // by coming last.
  const trailers = film.videos.results
    .filter(({ site, type }) => site === "YouTube" && type === "Trailer")
    .toSorted(
      (a, b) =>
        Number(a.official) - Number(b.official) ||
        Date.parse(a.published_at) - Date.parse(b.published_at),
    );
  return Object.fromEntries(trailers.map(({ iso_639_1: language, key }) => [language, key]));
}

function toRole(character: string): Actor["role"] {
  const name = character.replace(voiceNote, "").trim();
  return name ? { name, isVoice: voiceNote.test(character) } : null;
}

function toCast({ credits: { cast } }: TmdbFilm): Actor[] {
  // Someone with several parts can have an entry for each.
  return cast
    .filter(({ id }, index) => cast.findIndex((actor) => actor.id === id) === index)
    .slice(0, maxActors)
    .map(({ id, name, character, profile_path: photo }) => ({
      id,
      name,
      role: toRole(character),
      photoUrl: photo && `${pictureUrl}/${photoHeight}${photo}`,
    }));
}

export function createTmdbSource({
  token,
  fetch,
  timeoutMs = 4000,
}: {
  token: string;
  fetch: typeof globalThis.fetch;
  // Covers reading the answer and the poster as well as waiting for them. A search takes two steps,
  // and both together are shorter than the app waits for the server, so that the app learns what went
  // wrong.
  timeoutMs?: number;
}): FilmSource {
  // A new poster gets a new path at TMDB, so the colour of a path never changes.
  const posterColors = new Map<string, string>();

  async function readPosterColor(path: string, signal: AbortSignal): Promise<string> {
    const known = posterColors.get(path);
    if (known) {
      return known;
    }
    const response = await fetch(`${pictureUrl}/${readWidth}${path}`, { signal });
    if (!response.ok) {
      throw new Error(`TMDB answered with status ${response.status}`);
    }
    const color = await findMainColor(await response.arrayBuffer());
    posterColors.set(path, color);
    const [oldest] = posterColors.keys();
    if (posterColors.size > maxPosterColors && oldest !== undefined) {
      posterColors.delete(oldest);
    }
    return color;
  }

  async function toPoster(path: string, signal: AbortSignal): Promise<FilmPoster> {
    const urls = {
      url: `${pictureUrl}/${shownWidth}${path}`,
      largeUrl: `${pictureUrl}/${largeWidth}${path}`,
    };
    try {
      return { ...urls, color: await readPosterColor(path, signal) };
    } catch (error) {
      // The film is worth showing without the colour, and the app has neutral ones for it.
      console.error(`Reading the colour of the poster ${path} failed`, error);
      return { ...urls, color: null };
    }
  }

  // Returns undefined when TMDB has nothing at the path.
  async function read<Schema extends z.ZodType>(
    path: string,
    parameters: Record<string, string>,
    schema: Schema,
    signal: AbortSignal,
  ): Promise<z.infer<Schema> | undefined> {
    const url = new URL(path, apiUrl);
    url.search = new URLSearchParams(parameters).toString();

    let response: Response;
    let body: unknown;
    try {
      response = await fetch(url, {
        headers: { accept: "application/json", authorization: `Bearer ${token}` },
        signal,
      });
      body = response.ok ? await response.json() : undefined;
    } catch (error) {
      throw new FilmSourceError(`Requesting ${path} from TMDB failed`, { cause: error });
    }
    if (response.status === 404) {
      return undefined;
    }
    if (!response.ok) {
      throw new FilmSourceError(`TMDB answered with status ${response.status} for ${path}`);
    }
    const { data, error } = schema.safeParse(body);
    if (error) {
      throw new FilmSourceError(`TMDB answered in an unexpected shape for ${path}`, {
        cause: error,
      });
    }
    return data;
  }

  // Reads a path that belongs to TMDB's API itself and not to a single film.
  async function readExisting<Schema extends z.ZodType>(
    path: string,
    parameters: Record<string, string>,
    schema: Schema,
  ): Promise<z.infer<Schema>> {
    const data = await read(path, parameters, schema, AbortSignal.timeout(timeoutMs));
    if (data === undefined) {
      throw new FilmSourceError(`TMDB has nothing at ${path}`);
    }
    return data;
  }

  async function readFilmPage(
    path: string,
    parameters: Record<string, string>,
    page: number,
  ): Promise<FilmPage> {
    const { results, total_pages: pages } = await readExisting(
      path,
      { ...parameters, page: String(page) },
      filmPageSchema,
    );
    return { ids: results.map(({ id }) => id), nextPage: page < pages ? page + 1 : null };
  }

  return {
    async fetchFilm(id) {
      const signal = AbortSignal.timeout(timeoutMs);
      const film = await read(
        `/3/movie/${id}`,
        {
          language: "en-US",
          append_to_response: "release_dates,translations,videos,credits",
          // TMDB leaves out videos in other languages unless they are asked for.
          include_video_language: appLanguages.join(","),
        },
        filmSchema,
        signal,
      );
      return (
        film && {
          id: film.id,
          texts: toTexts(film),
          releases: toReleases(film),
          year: film.release_date ? Number(film.release_date.slice(0, "YYYY".length)) : null,
          runtime: film.runtime || null,
          genres: film.genres,
          trailers: toTrailers(film),
          cast: toCast(film),
          poster: film.poster_path === null ? null : await toPoster(film.poster_path, signal),
          isPopular: film.popularity >= minPopularity,
        }
      );
    },

    async searchFilms(query, language) {
      const { results } = await readExisting(
        "/3/search/movie",
        { query, language, include_adult: "false" },
        searchSchema,
      );
      return results.map(({ id }) => id);
    },

    listCinemaStarts({ country, from, until, genre }, page) {
      return readFilmPage(
        "/3/discover/movie",
        {
          region: country,
          // Limited and theatrical.
          with_release_type: "2|3",
          "release_date.gte": from,
          ...(until !== null && { "release_date.lte": until }),
          ...(genre !== null && { with_genres: String(genre) }),
          sort_by: "popularity.desc",
          include_adult: "false",
        },
        page,
      );
    },

    listTrendingFilms(page) {
      return readFilmPage("/3/trending/movie/week", {}, page);
    },

    async fetchGenres() {
      const { genres } = await readExisting(
        "/3/genre/movie/list",
        { language: "en" },
        genresSchema,
      );
      return genres;
    },

    async fetchCountries(language) {
      const countries = await readExisting(
        "/3/configuration/countries",
        { language },
        countriesSchema,
      );
      return countries.map(({ iso_3166_1: code, native_name: name }) => ({ code, name }));
    },
  };
}
