import type { Poster, Release } from "@popcue/contracts";

export interface FilmText {
  title: string;
  description: string | null;
}

export interface Film {
  id: number;
  // By ISO 639-1 language. A language is left out while nobody has translated the film into it.
  texts: { en: FilmText; [language: string]: FilmText };
  // By ISO 3166-1 country, for every country with a release of any type.
  releases: Record<string, Release[]>;
  poster: Poster | null;
}

// Raised when the source is slow, unreachable or answers with something other than a film.
export class FilmSourceError extends Error {
  override readonly name = "FilmSourceError";
}

export interface FilmSource {
  // Returns undefined when the source has no such film.
  fetchFilm(id: number): Promise<Film | undefined>;
}

export function filmText({ texts }: Film, language: string): FilmText {
  const text = texts[language] ?? texts.en;
  return { title: text.title, description: text.description ?? texts.en.description };
}
