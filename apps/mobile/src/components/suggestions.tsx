import type { FoundFilm } from "@popcue/contracts";
import { Link, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, Text, useColorScheme, View } from "react-native";
import { useFilmRequest } from "../film.ts";
import { type FilmListName, filmListNames, useFilmList, useGenres } from "../film-lists.ts";
import { palettes } from "../theme.ts";
import { Button } from "./button.tsx";
import { FilmList } from "./film-list.tsx";

const filmsPerSection = 3;

// The first films of a list. Its heading leads to the others.
function Section({
  name,
  films,
  openFilm,
  onOpenFilm,
}: {
  name: FilmListName;
  films: FoundFilm[];
  openFilm: number | null;
  onOpenFilm: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  const palette = palettes[useColorScheme() === "dark" ? "dark" : "light"];

  return (
    <View testID={`section-${name}`}>
      <Link href={{ pathname: "/films/[list]", params: { list: name } }} asChild>
        <Pressable
          testID={`open-${name}`}
          className="min-h-[52px] flex-row items-center gap-1 self-start active:opacity-60"
        >
          <Text className="shrink font-heading text-3xl text-foreground">
            {t(`discover.${name}`)}
          </Text>
          <SymbolView
            name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }}
            tintColor={palette.muted}
            size={24}
          />
        </Pressable>
      </Link>
      <FilmList films={films} openFilm={openFilm} onOpenFilm={onOpenFilm} />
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
      <Text role="heading" className="font-heading text-3xl text-foreground">
        {t("discover.genres")}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {genres.map(({ id, name }) => (
          <Button
            key={id}
            testID={`genre-${id}`}
            look="outlined"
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
  const [openBand, setOpenBand] = useState<{ list: FilmListName; film: number } | null>(null);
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

  return (
    <View testID="suggestions" className="gap-6">
      {failed.length > 0 && (
        <View role="alert" testID="suggestions-failed" className="w-full max-w-md gap-4">
          <Text className="font-bold text-foreground text-xl">{t("discover.loadFailed")}</Text>
          <Button
            testID="retry-suggestions"
            label={t("discover.retry")}
            onPress={() => {
              for (const { retry } of failed) {
                retry();
              }
            }}
          />
        </View>
      )}
      {settled.map((name) => {
        const films = lists[name].pages?.flat().slice(0, filmsPerSection) ?? [];
        return (
          films.length > 0 && (
            <Section
              key={name}
              name={name}
              films={films}
              openFilm={openBand?.list === name ? openBand.film : null}
              onOpenFilm={(film) => setOpenBand(film === null ? null : { list: name, film })}
            />
          )
        );
      })}
      {isLoading ? <ActivityIndicator /> : <Genres />}
    </View>
  );
}
