import {
  type CountriesError,
  type CountriesResponse,
  countriesRequestSchema,
} from "@popcue/contracts";
import { type FilmSource, FilmSourceError } from "@popcue/movies";
import { Hono } from "hono";
import { validator } from "hono/validator";

const countriesQuery = validator("query", (value, c) => {
  const { data } = countriesRequestSchema.safeParse(value);
  return data ?? c.json({ error: "invalid_request" } satisfies CountriesError, 400);
});

export function createCountryRoutes(films: FilmSource) {
  return new Hono().get("/", countriesQuery, async (c) => {
    const { language } = c.req.valid("query");
    try {
      const countries = await films.fetchCountries(language);
      return c.json({ countries } satisfies CountriesResponse, 200);
    } catch (error) {
      if (error instanceof FilmSourceError) {
        console.error(error);
        return c.json({ error: "film_source_failed" } satisfies CountriesError, 502);
      }
      throw error;
    }
  });
}
