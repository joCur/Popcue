import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useFilmSearch } from "../film-search.ts";
import { FilmList } from "./film-list.tsx";
import { Loading } from "./loading.tsx";
import { Message } from "./message.tsx";
import { PopcornScene } from "./popcorn-scene.tsx";

export function FilmSearchResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const { data: films, isError, isPlaceholderData, refetch } = useFilmSearch(query);

  if (!films) {
    return isError ? (
      <Message
        testID="search-failed"
        title={t("discover.searchFailed")}
        action={{ testID: "retry-search", label: t("discover.retry"), onPress: () => refetch() }}
      />
    ) : (
      <Loading />
    );
  }
  if (films.length === 0) {
    return (
      <Message
        testID="no-film"
        picture={<PopcornScene bucketHeight={56} />}
        title={t("discover.notFound")}
        hint={t("discover.notFoundHint")}
      />
    );
  }
  return (
    // Pale while it still shows the films of the previous search.
    <View className={isPlaceholderData ? "opacity-50" : ""}>
      <FilmList films={films} />
    </View>
  );
}
