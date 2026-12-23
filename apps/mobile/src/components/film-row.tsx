import { Platform, ScrollView } from "react-native";
import { type FilmInList, useFilmCards } from "../listed-films.ts";
import { FilmTile } from "./film-tile.tsx";

// Shows films next to each other, up to the edges of the screen and beyond.
export function FilmRow({
  films,
  posterWidth,
  isInTimeline = false,
}: {
  films: FilmInList[];
  posterWidth: number;
  // Next to the day on which all of them start. The saved ones stand out.
  isInTimeline?: boolean;
}) {
  const describeFilm = useFilmCards();

  return (
    <ScrollView
      horizontal
      // With a mouse, the bar is the only way to go on.
      showsHorizontalScrollIndicator={Platform.OS === "web"}
      className={isInTimeline ? "-mr-5" : "-mx-5"}
      contentContainerClassName={isInTimeline ? "gap-3 pr-5" : "gap-3 px-5"}
    >
      {films.map((film) => (
        <FilmTile
          key={film.id}
          {...describeFilm(film)}
          posterWidth={posterWidth}
          isInTimeline={isInTimeline}
        />
      ))}
    </ScrollView>
  );
}
