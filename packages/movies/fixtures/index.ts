import { readFileSync } from "node:fs";
import germanCountries from "./countries-de.json" with { type: "json" };
import english from "./film-9000001.json" with { type: "json" };
import french from "./film-9000002.json" with { type: "json" };
import withoutPoster from "./film-9000004.json" with { type: "json" };

// The films are invented and only their format is TMDB's, because its terms allow nobody to keep
// its data for longer than six months.
export const tmdbFilms = { english, french, withoutPoster };

// A part of the list. TMDB names a country in English where it has no translation.
export const tmdbCountries = {
  de: germanCountries,
  en: germanCountries.map((country) => ({ ...country, native_name: country.english_name })),
};

export const tmdbToken = "only.for.tests";

// A yellow figure in front of a larger blue sky.
const posterPicture = readFileSync(new URL("./poster.png", import.meta.url));

// Finds a film by a part of its title in any language, also in one that was not asked for.
function searchFilms(query: string) {
  const isMatch = (title: string) => title.toLowerCase().includes(query.toLowerCase());
  const results = Object.values(tmdbFilms)
    .filter(({ original_title, title, translations }) =>
      [original_title, title, ...translations.translations.map(({ data }) => data.title)].some(
        isMatch,
      ),
    )
    .map(({ genres, id, original_title, poster_path, release_date, title }) => ({
      genre_ids: genres.map((genre) => genre.id),
      id,
      original_title,
      poster_path,
      release_date,
      title,
    }));
  return { page: 1, results, total_pages: 1, total_results: results.length };
}

type TmdbFilm = (typeof tmdbFilms)[keyof typeof tmdbFilms];

// Leaves out the videos in other languages than the requested ones, as TMDB does.
function withRequestedVideos(film: TmdbFilm, parameters: URLSearchParams) {
  const languages = (
    parameters.get("include_video_language") ??
    parameters.get("language") ??
    "en"
  ).split(/[,-]/);
  const results = film.videos.results.filter(({ iso_639_1 }) => languages.includes(iso_639_1));
  return { ...film, videos: { results } };
}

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
    if (url.pathname === "/3/search/movie") {
      return Response.json(searchFilms(url.searchParams.get("query") ?? ""));
    }
    const film = Object.values(tmdbFilms).find(({ id }) => url.pathname === `/3/movie/${id}`);
    return film
      ? Response.json(withRequestedVideos(film, url.searchParams))
      : Response.json({ success: false, status_code: 34 }, { status: 404 });
  };

  return { fetch, requests, posterRequests };
}
