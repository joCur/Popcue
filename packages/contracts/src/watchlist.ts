import { z } from "zod";
import { listedFilmSchema } from "./film.ts";

// The film saved last comes first.
export const watchlistResponseSchema = z.object({ films: z.array(listedFilmSchema) });

export type WatchlistResponse = z.infer<typeof watchlistResponseSchema>;

export const watchlistErrorSchema = z.object({
  error: z.enum(["invalid_request", "film_not_found", "film_source_failed", "nothing_to_restore"]),
});

export type WatchlistError = z.infer<typeof watchlistErrorSchema>;
