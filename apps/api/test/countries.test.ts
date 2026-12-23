import { countriesErrorSchema, countriesResponseSchema } from "@popcue/contracts";
import { createTmdbSource } from "@popcue/movies";
import { createTmdbStandIn, tmdbCountries, tmdbToken } from "@popcue/movies/fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./app.ts";
import { createTestDatabase } from "./database.ts";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.drop();
});

describe("GET /api/countries", () => {
  it.each(["de", "en"] as const)(
    "lists all countries of TMDB with their names in %s",
    async (language) => {
      const app = createTestApp({ db: database.db });

      const response = await app.request(`/api/countries?language=${language}`);

      expect(response.status).toBe(200);
      expect(countriesResponseSchema.parse(await response.json()).countries).toEqual(
        tmdbCountries[language].map(({ iso_3166_1, native_name }) => ({
          code: iso_3166_1,
          name: native_name,
        })),
      );
    },
  );

  it("reports an error when TMDB fails", async () => {
    const films = createTmdbSource({
      token: tmdbToken,
      fetch: async () => new Response("", { status: 503 }),
    });
    const app = createTestApp({ db: database.db, films });

    const response = await app.request("/api/countries?language=en");

    expect(response.status).toBe(502);
    expect(countriesErrorSchema.parse(await response.json())).toEqual({
      error: "film_source_failed",
    });
  });

  it("keeps the lists apart from each other and asks TMDB once for each", async () => {
    const tmdb = createTmdbStandIn();
    const films = createTmdbSource({ token: tmdbToken, fetch: tmdb.fetch });
    const app = createTestApp({ db: database.db, films });

    for (const language of ["de", "en", "de", "en"]) {
      await app.request(`/api/countries?language=${language}`);
    }

    expect(tmdb.requests.map((url) => url.searchParams.get("language"))).toEqual(["de", "en"]);
  });
});
