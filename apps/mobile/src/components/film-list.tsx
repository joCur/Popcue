import { View } from "react-native";
import { type FilmInList, useFilmCards } from "../listed-films.ts";
import { FilmCard } from "./film-card.tsx";

// Shows films below each other, each with a button to save it or, on the watchlist, with the days
// until it starts.
export function FilmList({
  films,
  isWatchlist = false,
  largeFilm,
}: {
  films: FilmInList[];
  isWatchlist?: boolean;
  // The id of the film that stands out.
  largeFilm?: number | undefined;
}) {
  const describeFilm = useFilmCards();

  return (
    <View className="gap-2">
      {films.map((film) => {
        const { save, ...card } = describeFilm(film);
        return (
          <FilmCard
            key={film.id}
            {...card}
            isLarge={film.id === largeFilm}
            {...(!isWatchlist && { save })}
          />
        );
      })}
    </View>
  );
}
