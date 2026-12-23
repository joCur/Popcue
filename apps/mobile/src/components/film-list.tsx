import type { FoundFilm, ListedFilm } from "@popcue/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { listedFilmKey } from "../film.ts";
import { daysUntil, useToday } from "../today.ts";
import { useSavedFilms } from "../watchlist.ts";
import { FilmCard } from "./film-card.tsx";

// Shows films below each other, each with a button to save it or, on the watchlist, with the days
// until it starts.
export function FilmList({
  films,
  isWatchlist = false,
  largeFilm,
}: {
  films: (ListedFilm & Partial<Pick<FoundFilm, "year">>)[];
  isWatchlist?: boolean;
  // The id of the film that stands out.
  largeFilm?: number | undefined;
}) {
  const today = useToday();
  const queryClient = useQueryClient();
  const { isSaved, toggleSaved } = useSavedFilms();

  return (
    <View className="gap-2">
      {films.map((film) => {
        const { id, title, poster, releaseDate, year } = film;
        const daysLeft = releaseDate ? daysUntil(releaseDate, today) : -1;
        return (
          <FilmCard
            key={id}
            testID={`film-${id}`}
            title={title}
            poster={poster}
            releaseDate={releaseDate}
            year={year ?? null}
            {...(daysLeft >= 0 && { daysLeft })}
            isLarge={id === largeFilm}
            {...(!isWatchlist && {
              save: { isSaved: isSaved(id), onToggle: () => toggleSaved({ id, title }) },
            })}
            href={`/film/${id}`}
            onPressIn={() => queryClient.setQueryData<ListedFilm>(listedFilmKey(String(id)), film)}
          />
        );
      })}
    </View>
  );
}
