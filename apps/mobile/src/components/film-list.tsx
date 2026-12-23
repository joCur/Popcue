import { View } from "react-native";
import { type FilmInList, useFilmCards } from "../listed-films.ts";
import { FilmCard } from "./film-card.tsx";

// Shows films below each other. Those the user has seen have that mark instead of the button to save
// them. Without a button, a card shows the days until the film starts.
export function FilmList({
  films,
  button = "save",
  largeFilm,
  hasDates = true,
}: {
  films: FilmInList[];
  button?: "save" | "seen" | "none";
  // The id of the film that stands out.
  largeFilm?: number | undefined;
  // Without them where the day stands next to the list.
  hasDates?: boolean;
}) {
  const describeFilm = useFilmCards();

  return (
    <View className="gap-2">
      {films.map((film) => {
        const { save, seen, ...card } = describeFilm(film);
        const hasSeenButton = button === "seen" || (button === "save" && seen.isSeen);
        return (
          <FilmCard
            key={film.id}
            {...card}
            isLarge={film.id === largeFilm}
            hasDate={hasDates}
            {...(hasSeenButton ? { seen } : button === "save" && { save })}
          />
        );
      })}
    </View>
  );
}
