import { z } from "zod";
import { countryCodeSchema, languageSchema } from "./country.ts";
import { posterSchema } from "./poster.ts";

export type ReleaseType = "premiere" | "limited" | "theatrical" | "digital" | "physical" | "tv";

// A release of a film in one country.
export interface Release {
  // Calendar day as YYYY-MM-DD.
  date: string;
  type: ReleaseType;
}

// Tries the name out, because Intl.supportedValuesOf("timeZone") leaves out UTC and names such
// as "Asia/Kolkata".
function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const filmRequestSchema = z.object({
  language: languageSchema,
  // Left out while the app does not know the country. Films then come without release dates.
  country: countryCodeSchema.optional(),
  // IANA name, such as "Europe/Berlin". It decides which day is today.
  timeZone: z.string().refine(isTimeZone),
});

// Shorter ones match far too many films to be of use.
export const minSearchLength = 2;

export const filmSearchRequestSchema = filmRequestSchema.extend({
  query: z.string().trim().min(minSearchLength),
});

const genreSchema = z.object({
  // TMDB's number, by which the app translates the name.
  id: z.number().int(),
  // In English, for genres the app does not know.
  name: z.string(),
});

export type Genre = z.infer<typeof genreSchema>;

export const listedFilmSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  // Null while no cinema release is known in the requested country.
  releaseDate: z.iso.date().nullable(),
  poster: posterSchema.nullable(),
});

export type ListedFilm = z.infer<typeof listedFilmSchema>;

export const filmResponseSchema = listedFilmSchema.extend({
  description: z.string().nullable(),
  // In minutes. Null while nobody knows it.
  runtime: z.number().int().positive().nullable(),
  genres: z.array(genreSchema),
  // In the requested language, or in English where there is none. Null without either.
  trailer: z.object({ youtubeId: z.string() }).nullable(),
});

export type FilmResponse = z.infer<typeof filmResponseSchema>;

const foundFilmSchema = listedFilmSchema.extend({
  // Of the first release anywhere, for films without a release date. Null while no date is known in
  // any country.
  year: z.number().int().nullable(),
});

export type FoundFilm = z.infer<typeof foundFilmSchema>;

// The best match first.
export const filmSearchResponseSchema = z.object({ films: z.array(foundFilmSchema) });

export type FilmSearchResponse = z.infer<typeof filmSearchResponseSchema>;

export const filmErrorSchema = z.object({
  error: z.enum(["invalid_request", "film_not_found", "film_source_failed"]),
});

export type FilmError = z.infer<typeof filmErrorSchema>;
