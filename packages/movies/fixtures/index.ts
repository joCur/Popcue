import { readFileSync } from "node:fs";
import germanCountries from "./countries-de.json" with { type: "json" };
import english from "./film-9000001.json" with { type: "json" };
import french from "./film-9000002.json" with { type: "json" };

// The films are invented and only their format is TMDB's, because its terms allow nobody to keep
// its data for longer than six months.
export const tmdbFilms = { english, french };

// A part of the list. TMDB names a country in English where it has no translation.
export const tmdbCountries = {
  de: germanCountries,
  en: germanCountries.map((country) => ({ ...country, native_name: country.english_name })),
};

export const tmdbToken = "only.for.tests";

// A yellow figure in front of a larger blue sky.
const posterPicture = readFileSync(new URL("./poster.png", import.meta.url));

// Answers like TMDB for the films above, their posters and the countries, and records what it was asked.
export function createTmdbStandIn() {
  const requests: URL[] = [];
  const posterRequests: URL[] = [];

  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.host === "image.tmdb.org") {
      posterRequests.push(url);
      return new Response(posterPicture);
    }
    requests.push(url);
    if (new Headers(init?.headers).get("authorization") !== `Bearer ${tmdbToken}`) {
      return Response.json({ success: false, status_code: 7 }, { status: 401 });
    }
    if (url.pathname === "/3/configuration/countries") {
      return Response.json(tmdbCountries[url.searchParams.get("language") === "de" ? "de" : "en"]);
    }
    const film = Object.values(tmdbFilms).find(({ id }) => url.pathname === `/3/movie/${id}`);
    return film
      ? Response.json(film)
      : Response.json({ success: false, status_code: 34 }, { status: 404 });
  };

  return { fetch, requests, posterRequests };
}
