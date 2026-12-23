import type { FoundFilm } from "@popcue/contracts";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import { useFilmRequest } from "../film.ts";
import { type FilmListName, filmListNames, useFilmList, useGenres } from "../film-lists.ts";
import { Button } from "./button.tsx";
import { FilmRow } from "./film-row.tsx";
import { Loading } from "./loading.tsx";
import { Message } from "./message.tsx";
import { SectionLink } from "./section-link.tsx";

const filmsPerSection = 10;

// The first films of a list. Its heading leads to the others.
function Section({ name, films }: { name: FilmListName; films: FoundFilm[] }) {
  const { t } = useTranslation();

  return (
    <View testID={`section-${name}`}>
      <SectionLink
        testID={`open-${name}`}
        title={t(`discover.${name}`)}
        href={{ pathname: "/films/[list]", params: { list: name } }}
      />
      <FilmRow films={films} posterWidth={136} />
    </View>
  );
}

function Genres() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: genres } = useGenres();

  if (!genres || genres.length === 0) {
    return null;
  }
  return (
    <View testID="genres" className="gap-3">
      <Text role="heading" className="font-heading text-foreground text-section">
        {t("discover.genres")}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {genres.map(({ id, name }) => (
          <Button
            key={id}
            testID={`genre-${id}`}
            look="tonal"
            label={t(`genres.${id}`, { defaultValue: name })}
            onPress={() =>
              router.push({
                pathname: "/films/[list]",
                params: { list: "anticipated", genre: id },
              })
            }
          />
        ))}
      </View>
    </View>
  );
}

// What there is to browse without a search.
export function Suggestions() {
  const { t } = useTranslation();
  const { country } = useFilmRequest();
  const lists = {
    anticipated: useFilmList("anticipated"),
    recent: useFilmList("recent"),
    upcoming: useFilmList("upcoming"),
    trending: useFilmList("trending"),
  };

  // Sections below one that is still loading wait for it, so that nothing moves under a finger.
  const loading = filmListNames.findIndex((name) => lists[name].isLoading);
  const isLoading = country === undefined || loading !== -1;
  const settled = filmListNames.slice(0, isLoading ? Math.max(loading, 0) : undefined);
  const failed = settled.map((name) => lists[name]).filter(({ isFailed }) => isFailed);

  const failure = failed.length > 0 && (
    <Message
      testID="suggestions-failed"
      title={t("discover.loadFailed")}
      action={{
        testID: "retry-suggestions",
        label: t("discover.retry"),
        onPress: () => {
          for (const { retry } of failed) {
            retry();
          }
        },
      }}
    />
  );

  return (
    <View testID="suggestions" className="grow gap-6">
      {failure}
      {settled.map((name) => {
        const films = lists[name].pages?.flat().slice(0, filmsPerSection) ?? [];
        return films.length > 0 && <Section key={name} name={name} films={films} />;
      })}
      {!isLoading ? <Genres /> : settled.length > 0 ? <ActivityIndicator /> : <Loading />}
    </View>
  );
}
