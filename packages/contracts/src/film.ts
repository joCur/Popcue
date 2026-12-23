import { z } from "zod";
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
  // ISO 639-1, such as "de".
  language: z.string().regex(/^[a-z]{2}$/),
  // ISO 3166-1, such as "DE".
  country: z.string().regex(/^[A-Z]{2}$/),
  // IANA name, such as "Europe/Berlin". It decides which day is today.
  timeZone: z.string().refine(isTimeZone),
});

export const filmResponseSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  description: z.string().nullable(),
  // Null while no cinema release is known in the requested country.
  releaseDate: z.iso.date().nullable(),
  poster: posterSchema.nullable(),
});

export type FilmResponse = z.infer<typeof filmResponseSchema>;

export const filmErrorSchema = z.object({
  error: z.enum(["invalid_request", "film_not_found", "film_source_failed"]),
});

export type FilmError = z.infer<typeof filmErrorSchema>;
