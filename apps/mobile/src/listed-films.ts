import type { FoundFilm, ListedFilm, SeenFilm } from "@popcue/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { listedFilmKey } from "./film.ts";
import { daysUntil, useToday } from "./today.ts";
import { useSavedFilms } from "./watchlist.ts";

export type FilmInList = ListedFilm &
  Partial<Pick<FoundFilm, "year">> &
  Partial<Pick<SeenFilm, "rating" | "note">>;

// Returns what a card of a film needs, whatever the list looks like.
export function useFilmCards({ isWatchlist = false }: { isWatchlist?: boolean } = {}) {
  const today = useToday();
  const queryClient = useQueryClient();
  const { isSaved, toggleSaved, isSeen, toggleSeen } = useSavedFilms();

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
      // Nobody waits for a film they have seen.
      ...(daysLeft >= 0 && !isSeen(id) && { daysLeft }),
      href: `/film/${id}` as const,
      onPressIn: remember,
      save: {
        isSaved: isSaved(id),
        onToggle: () => {
          // The sign-in shows the film to whoever is signed out.
          remember();
          toggleSaved({ id, title });
        },
      },
      seen: {
        isSeen: isSeen(id),
        onToggle: () => toggleSeen({ id, title }, { isInPlace: isWatchlist }),
      },
    };
  };
}
