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

type TmdbFilm = (typeof tmdbFilms)[keyof typeof tmdbFilms];

export const tmdbGenres = [
  { id: 18, name: "Drama" },
  { id: 27, name: "Horror" },
  { id: 10749, name: "Romance" },
];

// A release as calendar day and as the number TMDB has for its type, 3 for a regular one in cinemas.
type InventedRelease = [day: string, type: 1 | 2 | 3 | 4 | 5 | 6];

// Makes up another film without a poster, for lists that need many of them.
export function inventFilm({
  id,
  title = `Film ${id}`,
  germanTitle,
  genre = 18,
  popularity = withoutPoster.popularity,
  releases,
}: {
  id: number;
  title?: string;
  germanTitle?: string | undefined;
  genre?: number;
  popularity?: number;
  releases: Record<string, InventedRelease[]>;
}): TmdbFilm {
  const [firstDay = ""] = Object.values(releases)
    .flat()
    .map(([day]) => day)
    .sort();
  return {
    ...withoutPoster,
    id,
    title,
    original_title: title,
    popularity,
    release_date: firstDay,
    genres: tmdbGenres.filter((known) => known.id === genre),
    translations: {
      translations: germanTitle
        ? [
            {
              iso_3166_1: "DE",
              iso_639_1: "de",
              name: "Deutsch",
              english_name: "German",
              data: { homepage: "", overview: "", runtime: 0, tagline: "", title: germanTitle },
            },
          ]
        : [],
    },
    release_dates: {
      results: Object.entries(releases).map(([country, inCountry]) => ({
        iso_3166_1: country,
        release_dates: inCountry.map(([day, type]) => ({
          certification: "",
          descriptors: [],
          iso_639_1: "",
          note: "",
          release_date: `${day}T00:00:00.000Z`,
          type,
        })),
      })),
    },
  };
}

const pageSize = 20;

// The date of a film in a list is that of its first release, whatever the list was asked for.
function toList(films: TmdbFilm[], page = 1) {
  const results = films
    .slice((page - 1) * pageSize, page * pageSize)
    .map(({ genres, id, original_title, poster_path, release_date, title }) => ({
      genre_ids: genres.map((genre) => genre.id),
      id,
      original_title,
      poster_path,
      release_date,
      title,
    }));
  return {
    page,
    results,
    total_pages: Math.ceil(films.length / pageSize),
    total_results: films.length,
  };
}

// Finds a film by a part of its title in any language, also in one that was not asked for.
function searchFilms(films: TmdbFilm[], query: string) {
  const isMatch = (title: string) => title.toLowerCase().includes(query.toLowerCase());
  return films.filter(({ original_title, title, translations }) =>
    [original_title, title, ...translations.translations.map(({ data }) => data.title)].some(
      isMatch,
    ),
  );
}

// A film matches when a single release has the country, one of the types and a day in between.
function discoverFilms(films: TmdbFilm[], parameters: URLSearchParams) {
  const types = parameters.get("with_release_type")?.split("|").map(Number) ?? [];
  const from = parameters.get("release_date.gte") ?? "";
  const until = parameters.get("release_date.lte") ?? "9999";
  const genre = parameters.get("with_genres");
  return films.filter(
    ({ genres, release_dates }) =>
      (genre === null || genres.some(({ id }) => id === Number(genre))) &&
      release_dates.results
        .filter(({ iso_3166_1 }) => iso_3166_1 === parameters.get("region"))
        .flatMap((inCountry) => inCountry.release_dates)
        .some(({ release_date, type }) => {
          const day = release_date.slice(0, "YYYY-MM-DD".length);
          return types.includes(type) && day >= from && day <= until;
        }),
  );
}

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

// Answers like TMDB for these films, their posters, the genres and the countries, and records what it was
// asked. The most popular film comes first.
export function createTmdbStandIn(films: TmdbFilm[] = Object.values(tmdbFilms)) {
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
    if (url.pathname === "/3/genre/movie/list") {
      return Response.json({ genres: tmdbGenres });
    }
    const page = Number(url.searchParams.get("page") ?? 1);
    if (url.pathname === "/3/search/movie") {
      return Response.json(toList(searchFilms(films, url.searchParams.get("query") ?? ""), page));
    }
    if (url.pathname === "/3/discover/movie") {
      return Response.json(toList(discoverFilms(films, url.searchParams), page));
    }
    if (url.pathname === "/3/trending/movie/week") {
      return Response.json(toList(films, page));
    }
    const film = films.find(({ id }) => url.pathname === `/3/movie/${id}`);
    return film
      ? Response.json(withRequestedVideos(film, url.searchParams))
      : Response.json({ success: false, status_code: 34 }, { status: 404 });
  };

  return { fetch, requests, posterRequests };
}
