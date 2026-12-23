import type { FoundFilm } from "@popcue/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { daysUntil } from "../days-until.ts";
import { useFilmSearch } from "../film-search.ts";
import { Button } from "./button.tsx";
import { FilmBand } from "./film-band.tsx";

function FoundFilmBand({
  film: { id, title, poster, releaseDate, year },
  isOpen,
  onPress,
}: {
  film: FoundFilm;
  isOpen: boolean;
  onPress: () => void;
}) {
  const daysLeft = releaseDate ? daysUntil(releaseDate) : 0;

  return (
    <FilmBand
      testID={`film-${id}`}
      title={title}
      poster={poster}
      releaseDate={releaseDate}
      year={year}
      {...(daysLeft > 0 && { daysLeft })}
      isOpen={isOpen}
      href={`/film/${id}`}
      onPress={onPress}
    />
  );
}

export function FilmSearchResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const { data: films, isError, isPlaceholderData, refetch } = useFilmSearch(query);
  const [openFilm, setOpenFilm] = useState<number | null>(null);

  if (!films) {
    return isError ? (
      <View role="alert" testID="search-failed" className="w-full max-w-md gap-4">
        <Text className="font-bold text-foreground text-xl">{t("discover.searchFailed")}</Text>
        <Button testID="retry-search" label={t("discover.retry")} onPress={() => refetch()} />
      </View>
    ) : (
      <ActivityIndicator />
    );
  }
  if (films.length === 0) {
    return (
      <View aria-live="polite" testID="no-film" className="w-full max-w-md gap-1">
        <Text className="font-bold text-foreground text-xl">{t("discover.notFound")}</Text>
        <Text className="font-medium text-base text-muted">{t("discover.notFoundHint")}</Text>
      </View>
    );
  }
  return (
    // Pale while it still shows the films of the previous search.
    <View className={`-mx-5 ${isPlaceholderData ? "opacity-50" : ""}`}>
      {films.map((film) => (
        <FoundFilmBand
          key={film.id}
          film={film}
          isOpen={film.id === openFilm}
          onPress={() => setOpenFilm(film.id === openFilm ? null : film.id)}
        />
      ))}
    </View>
  );
}
