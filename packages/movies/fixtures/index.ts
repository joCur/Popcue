import { readFileSync } from "node:fs";
import english from "./film-9000001.json" with { type: "json" };
import french from "./film-9000002.json" with { type: "json" };

// The films are invented and only their format is TMDB's, because its terms allow nobody to keep
// its data for longer than six months.
export const tmdbFilms = { english, french };

export const tmdbToken = "only.for.tests";

// A yellow figure in front of a larger blue sky.
const posterPicture = readFileSync(new URL("./poster.png", import.meta.url));

// Answers like TMDB for the films above and their posters, and records what it was asked.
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
    const film = Object.values(tmdbFilms).find(({ id }) => url.pathname === `/3/movie/${id}`);
    return film
      ? Response.json(film)
      : Response.json({ success: false, status_code: 34 }, { status: 404 });
  };

  return { fetch, requests, posterRequests };
}
