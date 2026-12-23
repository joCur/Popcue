import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionNotice } from "../../components/connection-notice.tsx";
import { CountryNotice } from "../../components/country-notice.tsx";
import { FilmList } from "../../components/film-list.tsx";
import { Loading } from "../../components/loading.tsx";
import { Message } from "../../components/message.tsx";
import { useFilmRequest } from "../../film.ts";
import { type FilmListName, filmListNames, useFilmList } from "../../film-lists.ts";

function WholeList({ name, genre }: { name: FilmListName; genre?: string }) {
  const { t } = useTranslation();
  const { left, right, bottom } = useSafeAreaInsets();
  const { country } = useFilmRequest();
  const { pages, isFailed, hasMore, loadMore, retry } = useFilmList(name, genre ? { genre } : {});
  const isCountryMissing = country === null && name !== "trending";
  const title = t(`discover.${name}`);

  const end = (
    <View className="w-full max-w-2xl grow self-center px-5 pt-6">
      {isFailed && (
        <Message
          testID="film-list-failed"
          title={t("discover.loadFailed")}
          action={{ testID: "retry-film-list", label: t("discover.retry"), onPress: retry }}
        />
      )}
      {!isFailed && !isCountryMissing && !pages && <Loading />}
      {!isFailed && pages && hasMore && <ActivityIndicator />}
      {pages?.flat().length === 0 && !hasMore && (
        <Message
          testID="no-films"
          symbol={{ ios: "film", android: "movie", web: "movie" }}
          title={t("discover.empty")}
        />
      )}
    </View>
  );

  return (
    <View
      testID="film-list-screen"
      className="flex-1 bg-background"
      style={{ paddingLeft: left, paddingRight: right }}
    >
      <Stack.Screen
        options={{ title: genre ? t(`genres.${genre}`, { defaultValue: title }) : title }}
      />
      <View className="w-full max-w-2xl self-center px-5">
        <ConnectionNotice />
        {isCountryMissing && <CountryNotice />}
      </View>
      {pages ? (
        <FlatList
          // One item for each answer of the server.
          data={pages}
          keyExtractor={(_, index) => String(index)}
          renderItem={({ item: films }) => (
            <View className="w-full max-w-2xl self-center px-5 pb-2">
              <FilmList films={films} />
            </View>
          )}
          // The list looks for its end only when it has rendered an item beyond the initial ones. With
          // more of them, it would stop after a few short answers that do not fill the screen.
          initialNumToRender={1}
          // In heights of the screen, so that the list goes on before somebody sees its end.
          onEndReachedThreshold={1}
          onEndReached={loadMore}
          ListFooterComponent={end}
          contentContainerClassName="grow"
          ListFooterComponentStyle={{ flexGrow: 1 }}
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
        />
      ) : (
        end
      )}
    </View>
  );
}

// All films of one of the lists on Discover.
export default function FilmListScreen() {
  const { list, genre } = useLocalSearchParams<{ list: string; genre?: string }>();
  const name = filmListNames.find((known) => known === list);

  return name ? <WholeList name={name} {...(genre && { genre })} /> : <Redirect href="/discover" />;
}
