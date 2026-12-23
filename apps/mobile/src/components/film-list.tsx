import type { FoundFilm, ListedFilm } from "@popcue/contracts";
import { View } from "react-native";
import { daysUntil, useToday } from "../today.ts";
import { useSavedFilms } from "../watchlist.ts";
import { FilmBand } from "./film-band.tsx";

const lowestBand = 64;

// The nearer the release, the higher the band. Most of the difference is in the next two months.
function heightForRelease(daysLeft: number | undefined): number {
  return daysLeft === undefined ? lowestBand : Math.round(72 + 40 * Math.exp(-daysLeft / 30));
}

// Shows films as bands over the full width of the screen, and at most one of them open.
export function FilmList({
  films,
  openFilm,
  isOrderedByRelease = false,
  onOpenFilm,
}: {
  films: (ListedFilm & Partial<Pick<FoundFilm, "year">> & { reminderDate?: string | null })[];
  openFilm: number | null;
  // Gives the bands the height that suits their release.
  isOrderedByRelease?: boolean;
  // Gets null when the open band closes.
  onOpenFilm: (id: number | null) => void;
}) {
  const today = useToday();
  const { isSaved, toggleSaved } = useSavedFilms();

  return (
    <View className="-mx-5">
      {films.map(({ id, title, poster, releaseDate, year, reminderDate }) => {
        const days = releaseDate ? daysUntil(releaseDate, today) : -1;
        const daysLeft = days < 0 ? undefined : days;
        return (
          <FilmBand
            key={id}
            testID={`film-${id}`}
            title={title}
            poster={poster}
            releaseDate={releaseDate}
            year={year ?? null}
            {...(reminderDate && { reminderDate })}
            {...(daysLeft !== undefined && { daysLeft })}
            {...(isOrderedByRelease && { minHeight: heightForRelease(daysLeft) })}
            isOpen={id === openFilm}
            isSaved={isSaved(id)}
            href={`/film/${id}`}
            onPress={() => onOpenFilm(id === openFilm ? null : id)}
            onToggleSaved={() => toggleSaved({ id, title })}
          />
        );
      })}
    </View>
  );
}
