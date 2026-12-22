import type { ReleaseType } from "@popcue/contracts";
import { z } from "zod";
import { type Film, type FilmSource, FilmSourceError } from "./film-source.ts";

const apiUrl = "https://api.themoviedb.org";

const releaseTypes: Record<1 | 2 | 3 | 4 | 5 | 6, ReleaseType> = {
  1: "premiere",
  2: "limited",
  3: "theatrical",
  4: "digital",
  5: "physical",
  6: "tv",
};

// Only the fields the mapping reads, so that additions on TMDB's side do not break it.
const filmSchema = z.object({
  id: z.number().int(),
  // In the requested language, or the original title where TMDB has none.
  title: z.string().min(1),
  original_title: z.string().min(1),
  original_language: z.string().min(1),
  overview: z.string(),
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
});

type TmdbFilm = z.infer<typeof filmSchema>;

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

export function createTmdbSource({
  token,
  fetch,
  timeoutMs = 5000,
}: {
  token: string;
  fetch: typeof globalThis.fetch;
  // Covers reading the answer as well as waiting for it. Shorter than the app waits for the server,
  // so that the app learns what went wrong.
  timeoutMs?: number;
}): FilmSource {
  return {
    async fetchFilm(id) {
      const url = new URL(`/3/movie/${id}`, apiUrl);
      url.searchParams.set("language", "en-US");
      url.searchParams.set("append_to_response", "release_dates,translations");

      let response: Response;
      let body: unknown;
      try {
        response = await fetch(url, {
          headers: { accept: "application/json", authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
        body = response.ok ? await response.json() : undefined;
      } catch (error) {
        throw new FilmSourceError(`Requesting film ${id} from TMDB failed`, { cause: error });
      }
      if (response.status === 404) {
        return undefined;
      }
      if (!response.ok) {
        throw new FilmSourceError(`TMDB answered with status ${response.status} for film ${id}`);
      }
      const { data: film, error } = filmSchema.safeParse(body);
      if (error) {
        throw new FilmSourceError(`TMDB answered in an unexpected shape for film ${id}`, {
          cause: error,
        });
      }
      return { id: film.id, texts: toTexts(film), releases: toReleases(film) };
    },
  };
}
