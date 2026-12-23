import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { useFilmSearch } from "../film-search.ts";
import { Button } from "./button.tsx";
import { FilmList } from "./film-list.tsx";

export function FilmSearchResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const [openFilm, setOpenFilm] = useState<number | null>(null);
  const { data: films, isError, isPlaceholderData, refetch } = useFilmSearch(query);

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
    <View className={isPlaceholderData ? "opacity-50" : ""}>
      <FilmList films={films} openFilm={openFilm} onOpenFilm={setOpenFilm} />
    </View>
  );
}
