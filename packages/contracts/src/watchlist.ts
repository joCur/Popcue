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

// The next release comes first. Films without a release date follow, then those that are out, the
// latest start first. Among films with the same date, the one saved last comes first.
export const watchlistResponseSchema = z.object({
  films: z.array(watchlistFilmSchema),
  // The films the user has seen, which are no longer among the others. The one marked last comes first,
  // and the release date is the last one that has passed, even if there is a later one.
  seen: z.array(listedFilmSchema),
});

export type WatchlistResponse = z.infer<typeof watchlistResponseSchema>;

// Null gives up the lead time of its own.
export const watchlistUpdateSchema = z.object({ leadTimeDays: leadTimeChoiceSchema.nullable() });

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
