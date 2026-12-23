import type { FilmResponse } from "@popcue/contracts";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/button.tsx";
import { ConnectionNotice } from "../../components/connection-notice.tsx";
import { CountryNotice } from "../../components/country-notice.tsx";
import { FilmHero } from "../../components/film-hero.tsx";
import { FilmReminder } from "../../components/film-reminder.tsx";
import { useFilm, useFilmRequest } from "../../film.ts";

function FilmDetails({ film: { runtime, genres, description } }: { film: FilmResponse }) {
  const { t } = useTranslation();
  const facts = [
    runtime && t("film.runtime", { count: runtime }),
    genres.map(({ id, name }) => t(`genres.${id}`, { defaultValue: name })).join(", "),
  ].filter(Boolean);

  return (
    <View className="max-w-2xl gap-3 px-5 py-6">
      {facts.length > 0 && (
        <Text testID="film-facts" className="font-bold text-base text-foreground">
          {facts.join(" · ")}
        </Text>
      )}
      {description && (
        <Text
          testID="film-description"
          className="font-medium text-[1.0625rem] text-foreground leading-[1.6rem]"
        >
          {description}
        </Text>
      )}
    </View>
  );
}

export default function FilmScreen() {
  const { t } = useTranslation();
  const { left, right, bottom } = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { country } = useFilmRequest();
  const { data: film, isError, refetch } = useFilm(id);

  return (
    <View
      testID="film-screen"
      className="flex-1 bg-background"
      style={{ paddingLeft: left, paddingRight: right }}
    >
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 24 }}>
        <View className="px-5">
          <ConnectionNotice />
          {/* Without a country there is no release date to show. */}
          {country === null && <CountryNotice />}
        </View>
        {film && (
          <>
            <FilmHero film={film} hasCountry={country !== null} />
            <FilmReminder id={film.id} />
            <FilmDetails film={film} />
          </>
        )}
        {!film &&
          (isError ? (
            <View role="alert" testID="film-failed" className="w-full max-w-md gap-4 px-5 pt-6">
              <Text className="font-bold text-foreground text-xl">{t("film.loadFailed")}</Text>
              <Button testID="retry-film" label={t("film.retry")} onPress={() => refetch()} />
            </View>
          ) : (
            <ActivityIndicator className="pt-6" />
          ))}
      </ScrollView>
    </View>
  );
}
