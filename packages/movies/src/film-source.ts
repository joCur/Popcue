import type { Actor, Country, Genre, Poster, Release } from "@popcue/contracts";

export interface FilmText {
  title: string;
  description: string | null;
}

export interface FilmPoster extends Poster {
  // The same picture, sharp enough to fill half of the screen.
  largeUrl: string;
}

export interface Film {
  id: number;
  // By ISO 639-1 language. A language is left out while nobody has translated the film into it.
  texts: { en: FilmText; [language: string]: FilmText };
  // By ISO 3166-1 country, for every country with a release of any type.
  releases: Record<string, Release[]>;
  // Of the first release anywhere. Null while no date is known in any country.
  year: number | null;
  // In minutes. Null while nobody knows it.
  runtime: number | null;
  genres: Genre[];
  // The id on YouTube by ISO 639-1 language, for the languages of the app.
  trailers: Record<string, string>;
  // The most important actors in the order of the credits, each of them once.
  cast: Actor[];
  poster: FilmPoster | null;
  // Whether many people all over the world look for it at the moment.
  isPopular: boolean;
}

// Raised when the source is slow, unreachable or answers in a shape nobody expects.
export class FilmSourceError extends Error {
  override readonly name = "FilmSourceError";
}

export interface FilmPage {
  // The most popular film first.
  ids: number[];
  // Null on the last page.
  nextPage: number | null;
}

// Which films to list by the day they start in the cinemas of a country.
export interface CinemaStarts {
  // ISO 3166-1.
  country: string;
  // Calendar days, both included. Without a last one, all later films count.
  from: string;
  until: string | null;
  // Null for films of all genres.
  genre: number | null;
}

export interface FilmSource {
  // Returns undefined when the source has no such film.
  fetchFilm(id: number): Promise<Film | undefined>;
  // Returns the ids of the films with a matching title in any language, the best match first. Titles
  // in the given ISO 639-1 language count more.
  searchFilms(query: string, language: string): Promise<number[]>;
  // Returns a page of the films that may start on these days, from page 1 on. Only the releases of a
  // film itself tell when it does.
  listCinemaStarts(starts: CinemaStarts, page: number): Promise<FilmPage>;
  // Returns a page of the films people all over the world look at most this week, from page 1 on.
  listTrendingFilms(page: number): Promise<FilmPage>;
  // Returns every genre a film can have, named in English.
  fetchGenres(): Promise<Genre[]>;
  // Returns every country a film can have a release in, named in an ISO 639-1 language.
  fetchCountries(language: string): Promise<Country[]>;
}

export function filmTrailer(
  { trailers }: Film,
  language: string,
  trailerLanguage = language,
): string | null {
  return trailers[trailerLanguage] ?? trailers[language] ?? trailers.en ?? null;
}

export function filmText({ texts }: Film, language: string): FilmText {
  const text = texts[language] ?? texts.en;
  return { title: text.title, description: text.description ?? texts.en.description };
}
