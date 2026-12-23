import type { FoundFilm, ListedFilm } from "@popcue/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { listedFilmKey } from "./film.ts";
import { daysUntil, useToday } from "./today.ts";
import { type ScreenPoint, useSavedFilms } from "./watchlist.ts";

export type FilmInList = ListedFilm & Partial<Pick<FoundFilm, "year">>;

// Returns what a card of a film needs, whatever the list looks like.
export function useFilmCards() {
  const today = useToday();
  const queryClient = useQueryClient();
  const { isSaved, toggleSaved } = useSavedFilms();

  return (film: FilmInList) => {
    const { id, title, poster, releaseDate, year } = film;
    const daysLeft = releaseDate ? daysUntil(releaseDate, today) : -1;
    const remember = () => queryClient.setQueryData<ListedFilm>(listedFilmKey(String(id)), film);

    return {
      testID: `film-${id}`,
      title,
      poster,
      releaseDate,
      year: year ?? null,
      ...(daysLeft >= 0 && { daysLeft }),
      href: `/film/${id}` as const,
      onPressIn: remember,
      save: {
        isSaved: isSaved(id),
        onToggle: (from?: ScreenPoint) => {
          // The sign-in shows the film to whoever is signed out.
          remember();
          toggleSaved({ id, title }, from);
        },
      },
    };
  };
}
