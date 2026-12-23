import type { FoundFilm, ListedFilm } from "@popcue/contracts";
import { useState } from "react";
import { View } from "react-native";
import { daysUntil } from "../days-until.ts";
import { useSavedFilms } from "../watchlist.ts";
import { FilmBand } from "./film-band.tsx";

// Shows films as bands over the full width of the screen and keeps only one of them open.
export function FilmList({ films }: { films: (ListedFilm & Partial<Pick<FoundFilm, "year">>)[] }) {
  const [openFilm, setOpenFilm] = useState<number | null>(null);
  const { isSaved, toggleSaved } = useSavedFilms();

  return (
    <View className="-mx-5">
      {films.map(({ id, title, poster, releaseDate, year }) => {
        const daysLeft = releaseDate ? daysUntil(releaseDate) : 0;
        return (
          <FilmBand
            key={id}
            testID={`film-${id}`}
            title={title}
            poster={poster}
            releaseDate={releaseDate}
            year={year ?? null}
            {...(daysLeft > 0 && { daysLeft })}
            isOpen={id === openFilm}
            isSaved={isSaved(id)}
            href={`/film/${id}`}
            onPress={() => setOpenFilm(id === openFilm ? null : id)}
            onToggleSaved={() => toggleSaved({ id, title })}
          />
        );
      })}
    </View>
  );
}
