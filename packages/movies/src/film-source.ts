import type { Country, Genre, Poster, Release } from "@popcue/contracts";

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
  poster: FilmPoster | null;
}

// Raised when the source is slow, unreachable or answers in a shape nobody expects.
export class FilmSourceError extends Error {
  override readonly name = "FilmSourceError";
}

export interface FilmSource {
  // Returns undefined when the source has no such film.
  fetchFilm(id: number): Promise<Film | undefined>;
  // Returns the ids of the films with a matching title in any language, the best match first. Titles
  // in the given ISO 639-1 language count more.
  searchFilms(query: string, language: string): Promise<number[]>;
  // Returns every country a film can have a release in, named in an ISO 639-1 language.
  fetchCountries(language: string): Promise<Country[]>;
}

export function filmTrailer({ trailers }: Film, language: string): string | null {
  return trailers[language] ?? trailers.en ?? null;
}

export function filmText({ texts }: Film, language: string): FilmText {
  const text = texts[language] ?? texts.en;
  return { title: text.title, description: text.description ?? texts.en.description };
}
