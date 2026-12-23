import { z } from "zod";
import { listedFilmSchema } from "./film.ts";

const watchlistFilmSchema = listedFilmSchema.extend({
  // Whether it has started in the requested country. It stays so when it returns to cinemas, and its
  // release date is then still the one that has passed.
  isOut: z.boolean(),
});

export type WatchlistFilm = z.infer<typeof watchlistFilmSchema>;

// The next release comes first. Films without a release date follow, then those that are out, the
// latest start first. Among films with the same date, the one saved last comes first.
export const watchlistResponseSchema = z.object({ films: z.array(watchlistFilmSchema) });

export type WatchlistResponse = z.infer<typeof watchlistResponseSchema>;

export const watchlistErrorSchema = z.object({
  error: z.enum(["invalid_request", "film_not_found", "film_source_failed", "nothing_to_restore"]),
});

export type WatchlistError = z.infer<typeof watchlistErrorSchema>;
