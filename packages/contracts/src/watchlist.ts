import { z } from "zod";
import { listedFilmSchema } from "./film.ts";
import { leadTimeChoiceSchema, leadTimeSchema } from "./lead-time.ts";

const watchlistFilmSchema = listedFilmSchema.extend({
  // Whether it has started in the requested country. It stays so when it returns to cinemas, and its
  // release date is then still the one that has passed.
  isOut: z.boolean(),
  // Null while the film follows the lead time in the settings of the user.
  leadTimeDays: leadTimeSchema.nullable(),
});

export type WatchlistFilm = z.infer<typeof watchlistFilmSchema>;

export const ratings = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type Rating = (typeof ratings)[number];

export const maxNoteLength = 500;

const seenFilmSchema = listedFilmSchema.extend({
  // The one in which it was marked, where the user is, or the one they have chosen instead.
  seenYear: z.number().int(),
  rating: z.literal(ratings).nullable(),
  note: z.string().nullable(),
});

export type SeenFilm = z.infer<typeof seenFilmSchema>;

// The next release comes first. Films without a release date follow, then those that are out, the
// latest start first. Among films with the same date, the one saved last comes first.
export const watchlistResponseSchema = z.object({
  films: z.array(watchlistFilmSchema),
  // The films the user has seen, which are no longer among the others. The latest year comes first, and
  // within a year the film marked last. The release date is the last one that has passed, even if there
  // is a later one.
  seen: z.array(seenFilmSchema),
});

export type WatchlistResponse = z.infer<typeof watchlistResponseSchema>;

// Null gives up the lead time of its own.
export const watchlistUpdateSchema = z.object({ leadTimeDays: leadTimeChoiceSchema.nullable() });

// What is left out stays as it is, and null takes it back.
export const seenFilmUpdateSchema = z
  .object({
    seenYear: z.number().int().min(1900).max(9999).exactOptional(),
    rating: z.literal(ratings).nullable().exactOptional(),
    note: z.string().trim().min(1).max(maxNoteLength).nullable().exactOptional(),
  })
  .refine((update) => Object.keys(update).length > 0);

export type SeenFilmUpdate = z.infer<typeof seenFilmUpdateSchema>;

export const watchlistErrorSchema = z.object({
  error: z.enum([
    "invalid_request",
    "film_not_found",
    "film_source_failed",
    "nothing_to_restore",
    "film_not_saved",
  ]),
});

export type WatchlistError = z.infer<typeof watchlistErrorSchema>;
